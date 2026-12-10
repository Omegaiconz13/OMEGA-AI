"""Tests for the permission-tier gate and the confirm contract."""

from __future__ import annotations

import pytest

from src.product.permissions import (
    ConsentGrant,
    GateOutcome,
    PermissionTier,
    TurnSource,
    classify_tier,
    gate,
    grant_for,
    payload_digest,
    preview_envelope,
    strip_for_model,
)


class _Tool:
    def __init__(self, name: str, **flags: bool) -> None:
        self.name = name
        for key, value in flags.items():
            setattr(self, key, value)


# --------------------------------------------------------------------------- #
# Classification
# --------------------------------------------------------------------------- #

@pytest.mark.parametrize(
    ("tool", "expected"),
    [
        (_Tool("get_price", is_readonly=True), PermissionTier.READ_ONLY),
        (_Tool("get_balance", is_readonly=True), PermissionTier.READ_ONLY),
        (_Tool("run_backtest", is_readonly=True), PermissionTier.READ_ONLY),
        (_Tool("write_file"), PermissionTier.ALWAYS_CONFIRM),
        (_Tool("place_order", is_trading_tool=True), PermissionTier.ALWAYS_CONFIRM),
        (_Tool("broker_place_order"), PermissionTier.ALWAYS_CONFIRM),
        (_Tool("withdraw_funds"), PermissionTier.MANUAL_ONLY),
        (_Tool("transfer_usdc", is_fund_moving=True), PermissionTier.ALWAYS_CONFIRM),
        (_Tool("unknown_thing"), PermissionTier.ALWAYS_CONFIRM),
    ],
)
def test_classify_tier(tool: _Tool, expected: PermissionTier) -> None:
    assert classify_tier(tool)[0] is expected


def test_declared_tier_wins_over_name_heuristic() -> None:
    tier, code = classify_tier(_Tool("withdraw_funds", permission_tier=int(PermissionTier.CONFIRM_ONCE)))
    assert tier is PermissionTier.CONFIRM_ONCE
    assert code == "declared"


def test_malformed_declaration_fails_closed() -> None:
    tier, code = classify_tier(_Tool("anything", permission_tier="not-a-tier"))
    assert tier is PermissionTier.ALWAYS_CONFIRM
    assert code == "declared_invalid"


def test_readonly_flag_beats_verb_like_name() -> None:
    # run_backtest reads the engine; it must not be gated by the "run" marker.
    assert classify_tier(_Tool("run_backtest", is_readonly=True))[0] is PermissionTier.READ_ONLY


# --------------------------------------------------------------------------- #
# Payload binding
# --------------------------------------------------------------------------- #

def test_payload_digest_is_order_insensitive() -> None:
    assert payload_digest({"a": 1, "b": 2}) == payload_digest({"b": 2, "a": 1})


def test_payload_digest_changes_with_any_field() -> None:
    base = payload_digest({"symbol": "BTC", "amount": 100})
    assert base != payload_digest({"symbol": "BTC", "amount": 1000})
    assert base != payload_digest({"symbol": "ETH", "amount": 100})


# --------------------------------------------------------------------------- #
# The ladder
# --------------------------------------------------------------------------- #

NOW = 1_000_000.0


def test_read_only_allows_immediately() -> None:
    decision = gate("get_price", {"symbol": "BTC"}, tier=PermissionTier.READ_ONLY, now=NOW)
    assert decision.outcome is GateOutcome.ALLOW


def test_money_tool_without_grant_previews() -> None:
    decision = gate("place_order", {"symbol": "BTC", "qty": 1}, tier=PermissionTier.ALWAYS_CONFIRM, now=NOW)
    assert decision.outcome is GateOutcome.PREVIEW
    assert decision.reason_code == "needs_confirm"


def test_matching_grant_allows_the_exact_call() -> None:
    payload = {"symbol": "BTC", "qty": 1}
    grant = grant_for("place_order", payload, tier=PermissionTier.ALWAYS_CONFIRM, now=NOW, ttl_seconds=120)
    decision = gate(
        "place_order", payload, tier=PermissionTier.ALWAYS_CONFIRM, grants=[grant], now=NOW + 10
    )
    assert decision.outcome is GateOutcome.ALLOW


def test_changing_any_parameter_voids_the_grant() -> None:
    payload = {"symbol": "BTC", "qty": 1}
    grant = grant_for("place_order", payload, tier=PermissionTier.ALWAYS_CONFIRM, now=NOW, ttl_seconds=120)
    changed = {"symbol": "BTC", "qty": 2}
    decision = gate(
        "place_order", changed, tier=PermissionTier.ALWAYS_CONFIRM, grants=[grant], now=NOW + 10
    )
    assert decision.outcome is GateOutcome.PREVIEW


def test_expired_grant_is_not_consent() -> None:
    payload = {"symbol": "BTC", "qty": 1}
    grant = grant_for("place_order", payload, tier=PermissionTier.ALWAYS_CONFIRM, now=NOW, ttl_seconds=30)
    decision = gate(
        "place_order", payload, tier=PermissionTier.ALWAYS_CONFIRM, grants=[grant], now=NOW + 31
    )
    assert decision.outcome is GateOutcome.PREVIEW


def test_manual_only_is_denied_for_autonomous_turns() -> None:
    for source in (TurnSource.CRON, TurnSource.AUTOPILOT, TurnSource.DELEGATION, TurnSource.WORKFLOW):
        decision = gate(
            "withdraw_funds",
            {"amount": 500},
            tier=PermissionTier.MANUAL_ONLY,
            source=source,
            now=NOW,
        )
        assert decision.outcome is GateOutcome.DENY
        assert decision.reason_code == "manual_only_autonomous"


def test_manual_only_previews_for_a_person() -> None:
    decision = gate("withdraw_funds", {"amount": 500}, tier=PermissionTier.MANUAL_ONLY, now=NOW)
    assert decision.outcome is GateOutcome.PREVIEW
    assert decision.reason_code == "manual_only_preview"


def test_autonomous_turn_cannot_use_a_session_grant_for_a_different_payload() -> None:
    approved = {"symbol": "BTC", "qty": 1}
    grant = grant_for("place_order", approved, tier=PermissionTier.CONFIRM_ONCE, now=NOW, ttl_seconds=600)
    decision = gate(
        "place_order",
        {"symbol": "ETH", "qty": 5},
        tier=PermissionTier.CONFIRM_ONCE,
        source=TurnSource.AUTOPILOT,
        grants=[grant],
        now=NOW + 5,
    )
    assert decision.outcome is GateOutcome.PREVIEW


def test_confirm_once_grant_covers_the_same_tool_once_approved() -> None:
    payload = {"query": "AAPL"}
    grant = grant_for("web_search", payload, tier=PermissionTier.CONFIRM_ONCE, now=NOW, ttl_seconds=600)
    decision = gate(
        "web_search", {"query": "MSFT"}, tier=PermissionTier.CONFIRM_ONCE, grants=[grant], now=NOW + 5
    )
    # Session-scoped grants cover later calls to the same tool.
    assert decision.outcome is GateOutcome.ALLOW
    assert decision.allowance_consumed is True


def test_grant_with_a_non_user_source_is_ignored() -> None:
    payload = {"symbol": "BTC"}
    forged = ConsentGrant(
        tool="place_order",
        payload_digest=payload_digest(payload),
        tier=PermissionTier.ALWAYS_CONFIRM,
        granted_at=NOW,
        expires_at=NOW + 60,
        source=TurnSource.AUTOPILOT.value,
    )
    decision = gate("place_order", payload, tier=PermissionTier.ALWAYS_CONFIRM, grants=[forged], now=NOW + 1)
    assert decision.outcome is GateOutcome.PREVIEW


# --------------------------------------------------------------------------- #
# Preview envelope
# --------------------------------------------------------------------------- #

def test_preview_envelope_hides_itself_from_the_model() -> None:
    payload = {"symbol": "BTC", "side": "long", "amount": 100, "leverage": 3}
    envelope = preview_envelope(
        tool_name="place_order",
        tier=PermissionTier.ALWAYS_CONFIRM,
        payload=payload,
        now=NOW,
        ttl_seconds=120,
    )
    assert envelope["status"] == "preview"
    assert envelope["model_visible"] is False
    assert envelope["digest"] == payload_digest(payload)
    fields = {row["field"] for row in envelope["rows"]}
    assert {"symbol", "side", "amount", "leverage"} <= fields
    assert len(envelope["non_approvals"]) == 4


def test_strip_for_model_names_the_tool_and_nothing_else() -> None:
    line = strip_for_model({"tool": "place_order"})
    assert "place_order" in line
    assert "approved" in line  # it says *not* to assume approval
