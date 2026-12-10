"""Append-only per-turn audit: one JSONL row per tool call and per turn.

The broker path already writes a rich audit (:mod:`src.live.audit`). This module
covers the other 95% of the system: ordinary tool calls, their permission tier,
the gate verdict, and — when a call is refused — why. Without it, the three
questions the desk actually needs to answer about itself have no answer:

* ``refusals(since)`` — what did we refuse, and under which rule?
* ``cap_bindings(since)`` — how often did a limit actually bind?
* ``by_symbol(symbol)`` — what happened on this instrument, in order?

Design rules:

1. **Append-only.** Rows are never rewritten. One file per UTC day.
2. **Redacted at the boundary.** :func:`redact` drops secret-shaped keys and
   truncates long values, so a row can be shared without leaking a key or a file.
3. **Never raises into the turn.** A failed write is logged and swallowed — an
   audit failure must not break a user's session, and the caller can detect it
   through the returned ``False``.
"""

from __future__ import annotations

import json
import logging
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable, Iterator, Mapping, Optional

from src.product.permissions import TIER_NAMES

__all__ = [
    "AuditLogger",
    "redact",
    "audit_root",
    "SECRET_KEY_MARKERS",
    "MAX_VALUE_CHARS",
]

logger = logging.getLogger(__name__)

#: Any argument key containing one of these is replaced with ``"[redacted]"``.
SECRET_KEY_MARKERS: tuple[str, ...] = (
    "api_key",
    "apikey",
    "secret",
    "token",
    "password",
    "passwd",
    "private_key",
    "mnemonic",
    "seed",
    "credential",
    "cookie",
    "authorization",
    "session_key",
)

#: Long values are truncated to this many characters.
MAX_VALUE_CHARS = 240

#: Keys whose values are file contents or bulky payloads; dropped entirely.
BULKY_KEY_MARKERS: tuple[str, ...] = ("content", "body", "bytes", "base64", "image", "screenshot")


def audit_root() -> Path:
    """Return the directory audit rows are written to.

    Defaults to ``<runs>/audit``; ``VT_AUDIT_DIR`` overrides it (tests, CI, and
    operators who keep state on another volume).

    Returns:
        Absolute path to the audit directory.
    """
    override = os.environ.get("VT_AUDIT_DIR")
    if override:
        return Path(override).expanduser()
    try:
        from src.config.paths import get_runs_dir

        return Path(get_runs_dir()) / "audit"
    except Exception:  # noqa: BLE001 - a missing config root must not break logging
        return Path.home() / ".vibe-trading" / "runs" / "audit"


def _is_secret(key: str) -> bool:
    lowered = key.casefold()
    return any(marker in lowered for marker in SECRET_KEY_MARKERS)


def _is_bulky(key: str) -> bool:
    lowered = key.casefold()
    return any(marker in lowered for marker in BULKY_KEY_MARKERS)


def redact(value: Any, *, _depth: int = 0) -> Any:
    """Return a copy of ``value`` safe to write to the audit log.

    Secret-shaped keys become ``"[redacted]"``, bulky keys (file contents,
    images) are dropped, strings are truncated, and nesting is bounded.

    Args:
        value: Any JSON-ish structure from tool arguments or results.
        _depth: Internal recursion guard.

    Returns:
        A JSON-serialisable structure.
    """
    if _depth > 6:
        return "…"
    if isinstance(value, Mapping):
        out: dict[str, Any] = {}
        for key, item in value.items():
            name = str(key)
            if _is_secret(name):
                out[name] = "[redacted]"
            elif _is_bulky(name):
                continue
            else:
                out[name] = redact(item, _depth=_depth + 1)
        return out
    if isinstance(value, (list, tuple)):
        return [redact(item, _depth=_depth + 1) for item in value[:50]]
    if isinstance(value, str):
        return value if len(value) <= MAX_VALUE_CHARS else value[:MAX_VALUE_CHARS] + "…"
    if isinstance(value, (int, float, bool)) or value is None:
        return value
    return str(value)[:MAX_VALUE_CHARS]


class AuditLogger:
    """Write and query per-turn audit rows.

    Args:
        root: Directory for the daily JSONL files. Defaults to :func:`audit_root`.
        clock: Injectable clock returning Unix seconds, so rows are deterministic
            in tests.
    """

    def __init__(self, root: Optional[Path] = None, clock: Any = None) -> None:
        self.root = Path(root) if root is not None else audit_root()
        self._clock = clock or time.time

    # -- writing ------------------------------------------------------------ #

    def _path_for(self, ts: float) -> Path:
        day = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d")
        return self.root / f"{day}.jsonl"

    def write(self, row: Mapping[str, Any]) -> bool:
        """Append one row, redacted and stamped with ``ts``.

        Args:
            row: Row payload; ``ts`` is added when absent.

        Returns:
            True when the row was written, False when the write failed (the
            failure is logged, never raised).
        """
        payload = dict(row)
        payload.setdefault("ts", self._clock())
        payload = redact(payload)
        path = self._path_for(float(payload["ts"]))
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open("a", encoding="utf-8") as handle:
                handle.write(json.dumps(payload, ensure_ascii=False, default=str) + "\n")
            return True
        except Exception as exc:  # noqa: BLE001 - auditing must never break a turn
            logger.warning("audit write failed: %s", exc)
            return False

    def tool_call(
        self,
        *,
        turn_id: str,
        tool: str,
        tier: int,
        verdict: str,
        source: str = "user",
        reason_code: str = "",
        route: str = "",
        skill: str = "",
        toolset: str = "",
        run_id: str = "",
        session_id: str = "",
        trace_id: str = "",
        args: Optional[Mapping[str, Any]] = None,
        digest: str = "",
        duration_ms: Optional[int] = None,
        blocked: bool = False,
        model_visible: bool = False,
    ) -> bool:
        """Record one tool call and its gate verdict.

        Args:
            turn_id: Identifier of the turn that issued the call.
            tool: Tool name.
            tier: Permission tier (1–4).
            verdict: ``allow`` / ``preview`` / ``deny``.
            source: ``user`` / ``cron`` / ``autopilot`` / ``delegation`` / ``workflow``.
            reason_code: Stable code from the gate (``needs_confirm`` etc.).
            route: Skills activated for the turn, comma separated.
            skill: Skill that led to the call, when known.
            toolset: Tool set the tool belongs to, when known.
            run_id: Run identifier.
            session_id: Session identifier.
            trace_id: Trace identifier shared by the turn's rows.
            args: Tool arguments (redacted here).
            digest: Payload digest the gate bound the decision to.
            duration_ms: Execution time, when the call completed.
            blocked: True when the call was refused.
            model_visible: False for preview envelopes the model must not see.

        Returns:
            True when the row was written.
        """
        return self.write(
            {
                "kind": "tool_call",
                "turn_id": turn_id,
                "run_id": run_id,
                "session_id": session_id,
                "trace_id": trace_id,
                "route": route,
                "skill": skill,
                "tool": tool,
                "toolset": toolset,
                "tier": int(tier),
                "source": source,
                "verdict": verdict,
                "reason_code": reason_code,
                "digest": digest,
                "args_redacted": dict(args or {}),
                "duration_ms": duration_ms,
                "blocked": bool(blocked),
                "model_visible": bool(model_visible),
            }
        )

    def turn(
        self,
        *,
        turn_id: str,
        source: str = "user",
        route: str = "",
        tool_calls: int = 0,
        refusals: int = 0,
        duration_ms: Optional[int] = None,
        run_id: str = "",
        session_id: str = "",
        trace_id: str = "",
    ) -> bool:
        """Record one completed turn.

        Args:
            turn_id: Turn identifier, shared with its tool-call rows.
            source: Who started the turn.
            route: Rendered routed skills.
            tool_calls: Number of tools dispatched.
            refusals: Number of calls the gate refused.
            duration_ms: Wall-clock duration.
            run_id: Run identifier.
            session_id: Session identifier.
            trace_id: Trace identifier.

        Returns:
            True when the row was written.
        """
        return self.write(
            {
                "kind": "turn",
                "turn_id": turn_id,
                "run_id": run_id,
                "session_id": session_id,
                "trace_id": trace_id,
                "route": route,
                "source": source,
                "tool_calls": int(tool_calls),
                "refusals": int(refusals),
                "duration_ms": duration_ms,
            }
        )

    # -- reading ------------------------------------------------------------ #

    def iter_rows(self, *, since: Optional[float] = None) -> Iterator[dict[str, Any]]:
        """Yield rows oldest first.

        Args:
            since: Optional Unix seconds lower bound.

        Yields:
            Parsed rows; malformed lines are skipped.
        """
        if not self.root.exists():
            return
        for path in sorted(self.root.glob("*.jsonl")):
            try:
                for line in path.read_text(encoding="utf-8").splitlines():
                    if not line.strip():
                        continue
                    try:
                        row = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    if since is not None and float(row.get("ts", 0)) < since:
                        continue
                    yield row
            except OSError:
                continue

    def _tool_rows(self, since: Optional[float]) -> Iterator[dict[str, Any]]:
        for row in self.iter_rows(since=since):
            if row.get("kind") == "tool_call":
                yield row

    def refusals(self, since: Optional[float] = None) -> list[dict[str, Any]]:
        """Return blocked or denied tool calls.

        Args:
            since: Optional lower bound in Unix seconds.

        Returns:
            Rows where the call did not run.
        """
        return [
            row
            for row in self._tool_rows(since)
            if row.get("blocked") or row.get("verdict") in {"deny", "block"}
        ]

    def cap_bindings(self, since: Optional[float] = None) -> dict[str, int]:
        """Count refusals per reason code — "how often did a limit bind?"

        Args:
            since: Optional lower bound in Unix seconds.

        Returns:
            Mapping of reason code to count.
        """
        counts: dict[str, int] = {}
        for row in self.refusals(since):
            code = str(row.get("reason_code") or "unknown")
            counts[code] = counts.get(code, 0) + 1
        return dict(sorted(counts.items(), key=lambda item: (-item[1], item[0])))

    def by_symbol(self, symbol: str, since: Optional[float] = None) -> list[dict[str, Any]]:
        """Return rows whose redacted arguments mention a symbol.

        Args:
            symbol: Ticker to match, case-insensitive.
            since: Optional lower bound in Unix seconds.

        Returns:
            Matching rows in order.
        """
        needle = symbol.casefold()
        out: list[dict[str, Any]] = []
        for row in self._tool_rows(since):
            args = row.get("args_redacted") or {}
            haystack = " ".join(str(value) for value in args.values()).casefold()
            if needle and needle in haystack:
                out.append(row)
        return out

    def tier_mix(self, since: Optional[float] = None) -> dict[str, int]:
        """Count tool calls per tier name.

        Args:
            since: Optional lower bound in Unix seconds.

        Returns:
            Mapping of tier name to count, plus a ``total`` entry.
        """
        counts: dict[str, int] = {name: 0 for name in TIER_NAMES.values()}
        total = 0
        for row in self._tool_rows(since):
            try:
                key = TIER_NAMES.get(int(row.get("tier", 0)))
            except (TypeError, ValueError):
                key = None
            if key:
                counts[key] += 1
                total += 1
        counts["total"] = total
        return counts


def summarize(rows: Iterable[Mapping[str, Any]]) -> dict[str, Any]:
    """Return a compact summary of a row sequence (used by the run view).

    Args:
        rows: Audit rows.

    Returns:
        Counts by kind, verdict and reason code.
    """
    by_kind: dict[str, int] = {}
    by_verdict: dict[str, int] = {}
    by_reason: dict[str, int] = {}
    for row in rows:
        kind = str(row.get("kind") or "unknown")
        by_kind[kind] = by_kind.get(kind, 0) + 1
        verdict = row.get("verdict")
        if verdict:
            by_verdict[str(verdict)] = by_verdict.get(str(verdict), 0) + 1
        reason = row.get("reason_code")
        if reason:
            by_reason[str(reason)] = by_reason.get(str(reason), 0) + 1
    return {
        "by_kind": dict(sorted(by_kind.items())),
        "by_verdict": dict(sorted(by_verdict.items())),
        "by_reason_code": dict(sorted(by_reason.items(), key=lambda item: (-item[1], item[0]))),
    }
