"""Tests for the deterministic skill router (L0 catalog)."""

from __future__ import annotations

import pytest

from src.product.routing import (
    KEYWORD_SCORE,
    KEYWORD_SCORE_CAP,
    SKILL_BODY_BUDGET_CHARS,
    RouterSkill,
    TurnContext,
    build_catalog,
    render_catalog,
    score_skill,
)


def _skill(name: str, description: str = "", **meta) -> RouterSkill:
    return RouterSkill.from_skill(
        {
            "name": name,
            "description": description,
            "category": meta.pop("category", "research"),
            **meta,
        }
    )


BACKTEST = _skill(
    "backtest-diagnose",
    "Diagnose failed or underperforming backtests, locate the root cause, and fix the issue",
    keywords=["backtest", "underperform", "drawdown"],
)
OPTIONS = _skill(
    "options-strategy",
    "Price and compare option strategies, greeks, and implied volatility",
    keywords=["option", "greeks", "implied volatility"],
)
FUNDAMENTALS = _skill(
    "financial-statements",
    "Read 10-K and 10-Q filings and compute financial statement ratios",
    keywords=["10-k", "10-q", "statement", "filings"],
)


def test_keyword_hit_scores_and_reports_the_reason() -> None:
    ctx = TurnContext(message="my backtest is underperforming, what went wrong?")
    score, reasons = score_skill(BACKTEST, ctx)
    assert score is not None
    assert score >= 100 - 50 + KEYWORD_SCORE
    assert any(reason.startswith("kw:") for reason in reasons)


def test_keyword_score_is_capped() -> None:
    ctx = TurnContext(message="backtest underperform drawdown")
    score, reasons = score_skill(BACKTEST, ctx)
    keyword_part = score - (100 - BACKTEST.priority)
    assert keyword_part == KEYWORD_SCORE_CAP
    assert len([r for r in reasons if r.startswith("kw:")]) <= 3


def test_stage_and_asset_class_add_their_scores() -> None:
    skill = _skill("crypto-derivatives", "perp funding and basis", stages=["decide"], asset_classes=["crypto"])
    plain, _ = score_skill(skill, TurnContext(message="hello"))
    with_context, reasons = score_skill(
        skill, TurnContext(message="hello", stage="decide", asset_class="crypto")
    )
    assert with_context - plain == 20 + 15
    assert "stage:decide" in reasons and "asset:crypto" in reasons


def test_signal_source_adds_its_score() -> None:
    skill = _skill("scheduled-brief", "daily market brief", signal_sources=["cron"])
    plain, _ = score_skill(skill, TurnContext(message="x"))
    with_signal, reasons = score_skill(skill, TurnContext(message="x", signal_source="cron"))
    assert with_signal - plain == 25
    assert "signal:cron" in reasons


def test_negative_keyword_drops_the_skill_entirely() -> None:
    skill = _skill("crypto-derivatives", "perp funding", negative_keywords=["stock split"])
    score, reasons = score_skill(skill, TurnContext(message="what does a stock split do to my perps?"))
    assert score is None
    assert reasons == ("drop:negative:stock split",)


def test_missing_env_drops_the_skill() -> None:
    skill = _skill("glassnode-macro", "MVRV bands", requires_env=["GLASSNODE_API_KEY"])
    assert score_skill(skill, TurnContext(message="mvrv"))[0] is None
    score, _ = score_skill(skill, TurnContext(message="mvrv", env=frozenset({"GLASSNODE_API_KEY"})))
    assert score is not None


def test_missing_toolset_drops_the_skill() -> None:
    skill = _skill("browser-research", "browse pages", requires_toolsets=["browser"])
    assert score_skill(skill, TurnContext(message="browse"))[0] is None
    assert score_skill(skill, TurnContext(message="browse", toolsets=frozenset({"browser"})))[0] is not None


def test_wrong_platform_drops_the_skill() -> None:
    skill = _skill("mac-only", "keychain helper", platforms=["darwin"])
    assert score_skill(skill, TurnContext(message="keychain", platform="win32"))[0] is None
    assert score_skill(skill, TurnContext(message="keychain", platform="darwin"))[0] is not None


def test_coactivation_boosts_a_named_partner() -> None:
    first = _skill("alpha-zoo", "alpha library", keywords=["alpha"], co_activate=["backtest-recipe"])
    partner = _skill("backtest-recipe", "recipe for a backtest", keywords=["recipe"])
    entries = build_catalog([first, partner], TurnContext(message="show me an alpha"))
    by_id = {entry.skill.id: entry for entry in entries}
    assert "co:alpha-zoo" in by_id["backtest-recipe"].reasons


def test_catalog_is_deterministic() -> None:
    skills = [BACKTEST, OPTIONS, FUNDAMENTALS]
    ctx = TurnContext(message="price the option and check the backtest")
    first = [(e.skill.id, e.score, e.reasons) for e in build_catalog(skills, ctx)]
    second = [(e.skill.id, e.score, e.reasons) for e in build_catalog(list(reversed(skills)), ctx)]
    assert first == second


def test_catalog_sorts_best_first_then_priority_then_id() -> None:
    low = _skill("aaa-no-hit", "nothing relevant")
    high = _skill("zzz-hit", "runs a backtest", keywords=["backtest"])
    entries = build_catalog([low, high], TurnContext(message="run a backtest"))
    assert entries[0].skill.id == "zzz-hit"


def test_budget_sheds_bodies_but_keeps_the_skill() -> None:
    big = RouterSkill.from_skill(
        {
            "name": "big-skill",
            "description": "matches backtest",
            "keywords": ["backtest"],
            "body": "x" * (SKILL_BODY_BUDGET_CHARS + 1),
        }
    )
    small = RouterSkill.from_skill(
        {"name": "small-skill", "description": "matches backtest", "keywords": ["backtest"], "body": "y" * 100}
    )
    entries = build_catalog([small, big], TurnContext(message="backtest"))
    by_id = {entry.skill.id: entry for entry in entries}
    assert all(entry.active for entry in entries)
    assert by_id["big-skill"].body_shed is True
    assert by_id["small-skill"].body_shed is False


def test_dropped_skills_are_listed_last_and_never_rendered() -> None:
    dropped = _skill("blocked-skill", "backtest helper", keywords=["backtest"], negative_keywords=["backtest"])
    entries = build_catalog([BACKTEST, dropped], TurnContext(message="backtest"))
    assert entries[-1].skill.id == "blocked-skill"
    rendered = render_catalog(entries)
    assert "blocked-skill" not in rendered
    assert "backtest-diagnose" in rendered


def test_render_catalog_includes_reasons_and_category() -> None:
    rendered = render_catalog(build_catalog([BACKTEST], TurnContext(message="my backtest broke")))
    assert "(" in rendered and "kw:backtest" in rendered


def test_empty_catalog_renders_an_explicit_marker() -> None:
    skill = _skill("gated", "needs a key", requires_env=["SOME_KEY"])
    assert "no skill matched" in render_catalog(build_catalog([skill], TurnContext(message="hi")))


def test_declared_and_name_keywords_are_strong() -> None:
    declared = _skill("thing", "irrelevant prose about nothing", keywords=["sharpe"])
    assert set(declared.strong_keywords) == {"thing", "sharpe"}
    assert declared.keywords[0] in declared.strong_keywords
    derived = _skill("thing", "compute a sharpe ratio quickly")
    assert "sharpe" in derived.keywords


def test_a_name_match_outranks_a_description_only_match() -> None:
    named = _skill("trade-journal", "Analyze a user's stored journal")
    mentions = _skill("portfolio-notes", "Keep notes about a trading journal")
    ctx = TurnContext(message="explain my journal")
    named_score, _ = score_skill(named, ctx)
    mentioned_score, _ = score_skill(mentions, ctx)
    assert named_score > mentioned_score


@pytest.mark.parametrize("message", ["", "   ", "hello there"])
def test_router_never_raises_on_thin_messages(message: str) -> None:
    entries = build_catalog([BACKTEST, OPTIONS], TurnContext(message=message))
    assert entries
