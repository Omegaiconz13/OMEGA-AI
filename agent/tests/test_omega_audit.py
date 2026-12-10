"""Tests for the per-turn audit log."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from src.product.audit import AuditLogger, redact, summarize


@pytest.fixture()
def logger_(tmp_path: Path) -> AuditLogger:
    return AuditLogger(root=tmp_path, clock=lambda: 1_765_100_000.0)


def test_row_is_written_as_one_line_of_json(logger_: AuditLogger, tmp_path: Path) -> None:
    assert logger_.tool_call(turn_id="t1", tool="get_price", tier=1, verdict="allow") is True
    rows = list(logger_.iter_rows())
    assert len(rows) == 1
    assert rows[0]["tool"] == "get_price"
    files = list(tmp_path.glob("*.jsonl"))
    assert len(files) == 1
    assert json.loads(files[0].read_text().strip())["kind"] == "tool_call"


def test_secrets_are_redacted_before_they_hit_disk(logger_: AuditLogger) -> None:
    logger_.tool_call(
        turn_id="t1",
        tool="place_order",
        tier=3,
        verdict="preview",
        args={"symbol": "BTC", "api_key": "sk-live-abc", "note": "x" * 400},
    )
    row = next(logger_.iter_rows())
    assert row["args_redacted"]["symbol"] == "BTC"
    assert row["args_redacted"]["api_key"] == "[redacted]"
    assert row["args_redacted"]["note"].endswith("…")
    assert len(row["args_redacted"]["note"]) <= 241


def test_bulky_payloads_are_dropped() -> None:
    clean = redact({"content": "a" * 10_000, "image": "base64…", "symbol": "ETH"})
    assert clean == {"symbol": "ETH"}


def test_nested_redaction_is_bounded() -> None:
    deep = payload = {"a": {"b": {"c": {"d": {"e": {"f": {"g": "deep"}}}}}}}
    assert redact(deep) is not payload  # copied, not mutated
    assert "deep" not in json.dumps(redact(deep))


def test_refusals_and_cap_bindings_are_queryable(logger_: AuditLogger) -> None:
    logger_.tool_call(turn_id="t1", tool="place_order", tier=3, verdict="deny", reason_code="manual_only_autonomous", blocked=True)
    logger_.tool_call(turn_id="t1", tool="place_order", tier=3, verdict="deny", reason_code="manual_only_autonomous", blocked=True)
    logger_.tool_call(turn_id="t2", tool="write_file", tier=3, verdict="preview", reason_code="needs_confirm")
    logger_.tool_call(turn_id="t2", tool="get_price", tier=1, verdict="allow")

    assert len(logger_.refusals()) == 2
    assert logger_.cap_bindings() == {"manual_only_autonomous": 2}


def test_by_symbol_reads_redacted_arguments(logger_: AuditLogger) -> None:
    logger_.tool_call(turn_id="t1", tool="get_price", tier=1, verdict="allow", args={"symbol": "btc-usdt"})
    logger_.tool_call(turn_id="t1", tool="get_price", tier=1, verdict="allow", args={"symbol": "ETH"})
    assert len(logger_.by_symbol("BTC")) == 1


def test_tier_mix_counts_by_tier(logger_: AuditLogger) -> None:
    logger_.tool_call(turn_id="t1", tool="get_price", tier=1, verdict="allow")
    logger_.tool_call(turn_id="t1", tool="write_file", tier=3, verdict="preview")
    mix = logger_.tier_mix()
    assert mix["READ_ONLY"] == 1
    assert mix["ALWAYS_CONFIRM"] == 1
    assert mix["total"] == 2


def test_since_filter_excludes_old_rows(tmp_path: Path) -> None:
    old = AuditLogger(root=tmp_path, clock=lambda: 1_000.0)
    old.tool_call(turn_id="t0", tool="get_price", tier=1, verdict="allow")
    new = AuditLogger(root=tmp_path, clock=lambda: 2_000.0)
    new.tool_call(turn_id="t1", tool="get_price", tier=1, verdict="allow")
    assert len(list(new.iter_rows())) == 2
    assert len(list(new.iter_rows(since=1_500.0))) == 1


def test_a_broken_line_does_not_break_the_reader(logger_: AuditLogger, tmp_path: Path) -> None:
    logger_.tool_call(turn_id="t1", tool="get_price", tier=1, verdict="allow")
    path = next(tmp_path.glob("*.jsonl"))
    with path.open("a", encoding="utf-8") as handle:
        handle.write("{not json}\n")
    assert len(list(logger_.iter_rows())) == 1


def test_write_failure_is_reported_not_raised(tmp_path: Path) -> None:
    blocker = tmp_path / "blocked"
    blocker.write_text("not a directory")
    logger_ = AuditLogger(root=blocker, clock=lambda: 1_000.0)
    assert logger_.tool_call(turn_id="t1", tool="x", tier=1, verdict="allow") is False


def test_turn_row_and_summary(logger_: AuditLogger) -> None:
    logger_.turn(turn_id="t1", route="backtest-diagnose", tool_calls=3, refusals=1)
    logger_.tool_call(turn_id="t1", tool="write_file", tier=3, verdict="deny", reason_code="needs_confirm", blocked=True)
    summary = summarize(logger_.iter_rows())
    assert summary["by_kind"] == {"tool_call": 1, "turn": 1}
    assert summary["by_verdict"] == {"deny": 1}
    assert summary["by_reason_code"] == {"needs_confirm": 1}
