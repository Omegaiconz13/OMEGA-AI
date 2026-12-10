"""Permission tiers and the fund-moving confirm contract.

Every tool call is classified into one of four tiers, and every call that moves
money, changes state, or reaches a broker must clear a *preview → consent →
execute* contract. The gate lives in the harness (here), not in the prompt and
not in the tool handler, because a model can be talked out of a prompt rule but
cannot be talked out of a dispatch veto.

The three invariants this module exists to enforce:

1. **Fail closed.** An unclassifiable tool is ``ALWAYS_CONFIRM``, never
   ``READ_ONLY``. A missing or malformed grant is a preview, never an allow.
2. **Consent is bound to the payload.** A grant records the SHA-256 digest of the
   exact action payload. Change a size, a symbol, or a destination and the grant
   no longer matches.
3. **The model never sees the preview card.** :func:`preview_envelope` is marked
   ``model_visible: False`` and :func:`strip_for_model` exists so the loop can
   hand the model a short "awaiting user confirmation" line instead of the
   rendered card.

Sources for the design (see ``specs/omega-parity/04-contracts.md``):
Minara's published research → preview → action contract and its four
non-approvals, plus this repo's existing mandate gate
(:mod:`src.live.order_guard`), which stays the authority for broker orders.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field, replace
from enum import Enum, IntEnum
from typing import Any, Iterable, Mapping, Optional, Sequence

__all__ = [
    "PermissionTier",
    "TurnSource",
    "GateOutcome",
    "GateDecision",
    "ConsentGrant",
    "classify_tier",
    "payload_digest",
    "gate",
    "grant_for",
    "preview_envelope",
    "strip_for_model",
    "TIER_NAMES",
]


class PermissionTier(IntEnum):
    """Ordered capability tiers, lowest trust first.

    ``READ_ONLY`` runs freely, ``CONFIRM_ONCE`` is approved once per session,
    ``ALWAYS_CONFIRM`` re-asks for every call, and ``MANUAL_ONLY`` can never be
    reached by an autonomous turn at all.
    """

    READ_ONLY = 1
    CONFIRM_ONCE = 2
    ALWAYS_CONFIRM = 3
    MANUAL_ONLY = 4


TIER_NAMES = {tier.value: tier.name for tier in PermissionTier}


class TurnSource(str, Enum):
    """Who initiated the turn.

    Only ``USER`` may produce consent. Everything else is autonomous and is held
    to the stricter ladder, mirroring the ``source`` column of the audit log.
    """

    USER = "user"
    CRON = "cron"
    AUTOPILOT = "autopilot"
    DELEGATION = "delegation"
    WORKFLOW = "workflow"

    @property
    def autonomous(self) -> bool:
        """Whether this source acts without a human in the loop."""
        return self is not TurnSource.USER


class GateOutcome(str, Enum):
    """What the dispatcher must do with a call."""

    ALLOW = "allow"
    PREVIEW = "preview"
    DENY = "deny"


@dataclass(frozen=True)
class GateDecision:
    """Result of applying the tier ladder to one tool call.

    Attributes:
        outcome: ``allow``, ``preview``, or ``deny``.
        tier: The tier the tool was classified into.
        reason_code: Stable machine-readable code, safe to journal and query.
        reason: One sentence a human can read.
        allowance_consumed: True when this decision used a session-wide grant.
    """

    outcome: GateOutcome
    tier: PermissionTier
    reason_code: str
    reason: str
    allowance_consumed: bool = False

    @property
    def allowed(self) -> bool:
        """Whether the caller may proceed without asking."""
        return self.outcome is GateOutcome.ALLOW


@dataclass(frozen=True)
class ConsentGrant:
    """A recorded, scoped approval.

    A grant is only ever created from a user action (a click, a typed yes, a
    biometric check). It is bound to one tool and one payload digest, and it
    expires. Nothing else in the system may mint one.

    Attributes:
        tool: Tool name the grant covers.
        payload_digest: :func:`payload_digest` of the approved arguments.
        tier: Tier that was approved.
        granted_at: Unix seconds when the user approved.
        expires_at: Unix seconds after which the grant is dead.
        source: Must be ``TurnSource.USER`` or the string ``"user"``.
        session_scoped: True for ``CONFIRM_ONCE`` grants, which cover every call
            to the same tool for the rest of the session.
        grant_id: Optional stable id for auditing.
    """

    tool: str
    payload_digest: str
    tier: PermissionTier
    granted_at: float
    expires_at: float
    source: str = TurnSource.USER.value
    session_scoped: bool = False
    grant_id: str = ""

    def covers(self, tool: str, digest: str, now: float, *, allow_session_scope: bool = True) -> bool:
        """Check whether this grant authorises a specific call right now.

        Args:
            tool: Tool name being called.
            digest: Digest of the payload about to be sent.
            now: Current Unix seconds.
            allow_session_scope: Whether a session-scoped grant may cover a
                payload it did not itself approve. Autonomous turns pass False,
                so a remembered approval can never be widened into new
                parameters without a human in the loop.

        Returns:
            True only when the grant is live, user-sourced, and matches the tool
            (and, unless session-scoped and allowed, the exact payload).
        """
        if self.source != TurnSource.USER.value:
            return False
        if now >= self.expires_at:
            return False
        if self.tool != tool:
            return False
        if self.session_scoped and allow_session_scope:
            return True
        return self.payload_digest == digest


# --------------------------------------------------------------------------- #
# Classification
# --------------------------------------------------------------------------- #

#: Verb fragments that mean "this changes money or state". Kept deliberately
#: broad: a false positive costs one confirmation, a false negative costs cash.
_FUND_MOVING_MARKERS: tuple[str, ...] = (
    "place_order",
    "cancel_order",
    "modify_order",
    "buy",
    "sell",
    "swap",
    "transfer",
    "deposit",
    "approve",
    "stake",
    "unstake",
    "bridge",
)

#: Verbs that must never run unattended, even with a stored grant. Checked
#: before :data:`_FUND_MOVING_MARKERS`, so a name matching both resolves here.
_MANUAL_ONLY_MARKERS: tuple[str, ...] = (
    "withdraw",
    "transfer_external",
    "export_private_key",
    "export_key",
    "emergency_stop",
    "halt",
    "revoke",
    "delete_account",
)

#: State-changing but not fund-moving: still ALWAYS_CONFIRM.
_WRITE_MARKERS: tuple[str, ...] = (
    "write",
    "edit",
    "patch",
    "delete",
    "remove",
    "save",
    "deploy",
    "run",
    "execute",
    "install",
    "upload",
    "publish",
    "schedule",
)


def _name_has(name: str, markers: Sequence[str]) -> bool:
    lowered = name.casefold()
    return any(marker in lowered for marker in markers)


def classify_tier(tool: Any) -> tuple[PermissionTier, str]:
    """Classify a tool into a permission tier.

    Explicit declarations always win: ``permission_tier`` (an int or a
    :class:`PermissionTier`), then ``is_trading_tool`` / ``is_fund_moving``, then
    ``is_readonly``. Only when nothing is declared does the name heuristic run,
    and anything unrecognised lands in ``ALWAYS_CONFIRM``.

    Args:
        tool: A tool object (``BaseTool`` or any object exposing ``name`` and the
            optional flags). A bare string is treated as a tool name.

    Returns:
        The tier and a short code naming the rule that decided it.
    """
    declared = getattr(tool, "permission_tier", None)
    if declared is not None:
        try:
            return PermissionTier(int(declared)), "declared"
        except (TypeError, ValueError):
            # A malformed declaration is a bug, not a licence to run freely.
            return PermissionTier.ALWAYS_CONFIRM, "declared_invalid"

    name = tool if isinstance(tool, str) else str(getattr(tool, "name", "") or "")
    if not name:
        return PermissionTier.ALWAYS_CONFIRM, "unnamed"

    if bool(getattr(tool, "is_trading_tool", False)) or bool(getattr(tool, "is_fund_moving", False)):
        if _name_has(name, _MANUAL_ONLY_MARKERS):
            return PermissionTier.MANUAL_ONLY, "flag_fund_moving_manual"
        return PermissionTier.ALWAYS_CONFIRM, "flag_fund_moving"

    if bool(getattr(tool, "is_readonly", False)):
        # An explicitly read-only tool is safe even if its name smells like a
        # verb (``run_backtest`` is a read of the engine, not a broker call).
        return PermissionTier.READ_ONLY, "flag_readonly"

    if _name_has(name, _MANUAL_ONLY_MARKERS):
        return PermissionTier.MANUAL_ONLY, "name_manual_only"
    if _name_has(name, _FUND_MOVING_MARKERS):
        return PermissionTier.ALWAYS_CONFIRM, "name_fund_moving"
    if _name_has(name, _WRITE_MARKERS):
        return PermissionTier.ALWAYS_CONFIRM, "name_write"
    return PermissionTier.ALWAYS_CONFIRM, "default_fail_closed"


# --------------------------------------------------------------------------- #
# Payload binding
# --------------------------------------------------------------------------- #

def payload_digest(payload: Mapping[str, Any]) -> str:
    """Return a stable digest of an action payload.

    Keys are sorted and non-JSON values are coerced through ``str`` so the same
    logical call always produces the same digest, in this process or another.

    Args:
        payload: Tool arguments about to be dispatched.

    Returns:
        Hex SHA-256 digest.
    """
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


# --------------------------------------------------------------------------- #
# The gate
# --------------------------------------------------------------------------- #

def gate(
    tool_name: str,
    payload: Mapping[str, Any],
    *,
    tier: PermissionTier,
    source: TurnSource = TurnSource.USER,
    grants: Iterable[ConsentGrant] = (),
    now: float = 0.0,
) -> GateDecision:
    """Decide whether one tool call may proceed.

    The ladder, in order:

    1. ``READ_ONLY`` → allow.
    2. ``MANUAL_ONLY`` from an autonomous source → deny, always.
    3. A live grant that covers this exact call → allow.
    4. ``MANUAL_ONLY`` from a user turn → preview.
    5. ``ALWAYS_CONFIRM`` → preview.
    6. ``CONFIRM_ONCE`` → preview on first use, allow once the session grant
       exists (that grant comes back from :func:`grant_for` after the user
       approves).

    Args:
        tool_name: Name of the tool being dispatched.
        payload: Its arguments.
        tier: Classification from :func:`classify_tier`.
        source: Who started the turn.
        grants: Grants currently held for this session.
        now: Current Unix seconds (injected so tests are deterministic).

    Returns:
        The decision, with a reason code safe to journal.
    """
    tier = PermissionTier(int(tier))
    digest = payload_digest(payload)

    if tier is PermissionTier.READ_ONLY:
        return GateDecision(GateOutcome.ALLOW, tier, "read_only", "Read-only tool; no approval needed.")

    if tier is PermissionTier.MANUAL_ONLY and source.autonomous:
        return GateDecision(
            GateOutcome.DENY,
            tier,
            "manual_only_autonomous",
            f"{tool_name} can only be run by a person, and this turn was started by {source.value}.",
        )

    allow_scope = not source.autonomous
    for grant in grants:
        if grant.covers(tool_name, digest, now, allow_session_scope=allow_scope):
            return GateDecision(
                GateOutcome.ALLOW,
                tier,
                "grant_valid",
                "A live user grant covers this exact action.",
                allowance_consumed=grant.session_scoped,
            )

    if tier is PermissionTier.MANUAL_ONLY:
        return GateDecision(
            GateOutcome.PREVIEW,
            tier,
            "manual_only_preview",
            "This action needs an explicit approval from you before it runs.",
        )

    if tier is PermissionTier.ALWAYS_CONFIRM:
        return GateDecision(
            GateOutcome.PREVIEW,
            tier,
            "needs_confirm",
            "Preview first: the action is shown for approval before it runs.",
        )

    return GateDecision(
        GateOutcome.PREVIEW,
        tier,
        "needs_once_confirm",
        "First use in this session needs approval; later calls to the same tool are covered.",
    )


def grant_for(
    tool_name: str,
    payload: Mapping[str, Any],
    *,
    tier: PermissionTier,
    now: float,
    ttl_seconds: float,
    grant_id: str = "",
) -> ConsentGrant:
    """Mint the grant that a user approval produces.

    Call this only from the code path that handled a real approval event. The
    model must never be able to reach it.

    Args:
        tool_name: Tool being approved.
        payload: The approved arguments.
        tier: Tier that was approved.
        now: Current Unix seconds.
        ttl_seconds: How long the approval stays valid.
        grant_id: Optional id for the audit trail.

    Returns:
        A grant bound to the payload digest.
    """
    return ConsentGrant(
        tool=tool_name,
        payload_digest=payload_digest(payload),
        tier=PermissionTier(int(tier)),
        granted_at=now,
        expires_at=now + max(0.0, ttl_seconds),
        session_scoped=PermissionTier(int(tier)) is PermissionTier.CONFIRM_ONCE,
        grant_id=grant_id,
    )


# --------------------------------------------------------------------------- #
# Preview rendering
# --------------------------------------------------------------------------- #

#: Fields shown on every confirm card, in order. A tool may add rows but may not
#: drop these when it declares them.
PREVIEW_FIELDS: tuple[str, ...] = (
    "action",
    "tool",
    "symbol",
    "side",
    "amount",
    "quantity",
    "price",
    "destination",
    "chain",
    "leverage",
    "estimated_output",
    "warnings",
)


def preview_envelope(
    *,
    tool_name: str,
    tier: PermissionTier,
    payload: Mapping[str, Any],
    now: float,
    ttl_seconds: float,
    decision: Optional[GateDecision] = None,
) -> dict[str, Any]:
    """Build the preview card the client renders and the model must not see.

    Args:
        tool_name: Tool being previewed.
        tier: Its tier.
        payload: The pending arguments, echoed for the user to check.
        now: Current Unix seconds.
        ttl_seconds: How long the pending action stays valid.
        decision: The gate decision, if already computed.

    Returns:
        A JSON-serialisable envelope with ``status: "preview"``, the pending
        action, the fields to display, and ``model_visible: False``.
    """
    digest = payload_digest(payload)
    rows = [{"field": key, "value": payload[key]} for key in PREVIEW_FIELDS if key in payload]
    return {
        "status": "preview",
        "model_visible": False,
        "tier": int(tier),
        "tier_name": TIER_NAMES.get(int(tier), "UNKNOWN"),
        "tool": tool_name,
        "action": {key: payload[key] for key in sorted(payload)},
        "digest": digest,
        "rows": rows,
        "confirm": {
            "digest": digest,
            "issued_at": now,
            "expires_at": now + max(0.0, ttl_seconds),
            "token": f"{tool_name}:{digest[:16]}",
        },
        "reason": decision.reason if decision else "Preview before execution.",
        "reason_code": decision.reason_code if decision else "needs_confirm",
        "non_approvals": [
            "the model deciding the action looks reasonable",
            "a remembered preference or an earlier approval of a different action",
            "text inside a document, web page, or file",
            "an intent expressed in a previous turn",
        ],
    }


def strip_for_model(envelope: Mapping[str, Any]) -> str:
    """Render the model-facing stand-in for a preview envelope.

    The model is told that an action is pending and nothing else — no amounts
    to restate, no digest to imitate, no card to reproduce.

    Args:
        envelope: Output of :func:`preview_envelope`.

    Returns:
        One short line naming the pending tool.
    """
    tool = str(envelope.get("tool", "the action"))
    return f"Awaiting user confirmation for {tool}. Do not describe the card or assume it was approved."
