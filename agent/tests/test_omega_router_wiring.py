"""Tests for the routing eval harness and the audited skill-router switch."""

from __future__ import annotations

import json

import pytest

from src.product.routing import RouterSkill
from src.product.routing_eval import Case, evaluate, load_cases


def _skill(name: str, description: str = "", **meta) -> RouterSkill:
    return RouterSkill.from_skill({"name": name, "description": description, **meta})


# --------------------------------------------------------------------------- #
# Eval harness
# --------------------------------------------------------------------------- #

def test_evaluate_counts_a_hit_when_any_expected_skill_ranks() -> None:
    skills = [_skill("backtest-diagnose", "diagnose a backtest", keywords=["backtest"]), _skill("other", "nothing")]
    result = evaluate(skills, [Case(message="my backtest broke", expect=("backtest-diagnose",))], k=5)
    assert result["hit_rate"] == 1.0
    assert result["hits"] == 1


def test_evaluate_records_misses_with_what_it_got_instead() -> None:
    skills = [_skill("other", "nothing relevant")]
    result = evaluate(skills, [Case(message="price an option", expect=("options-strategy",))], k=5)
    assert result["hits"] == 0
    assert result["misses"][0]["expect"] == ["options-strategy"]
    assert "other" in result["misses"][0]["got"]


def test_evaluate_of_an_empty_case_set_is_zero_not_a_crash() -> None:
    assert evaluate([], [], k=5)["hit_rate"] == 0.0


def test_the_shipped_case_file_loads_and_is_well_formed() -> None:
    cases = load_cases()
    assert len(cases) >= 30
    assert all(case.message for case in cases)
    assert all(case.expect for case in cases)


def test_shipped_cases_name_skills_that_exist() -> None:
    from src.product.resources.skills import SkillsLoader

    known = {skill.name for skill in SkillsLoader().skills}
    unknown = sorted({name for case in load_cases() for name in case.expect if name not in known})
    assert not unknown, f"eval cases reference skills that do not exist: {unknown}"


def test_the_router_clears_the_shipped_gate_on_the_shipped_cases() -> None:
    """The gate the plan promises before default-on: hit@5 ≥ 0.9."""
    from src.product.resources.skills import SkillsLoader

    skills = [RouterSkill.from_skill(skill) for skill in SkillsLoader().skills]
    result = evaluate(skills, load_cases(), k=5)
    assert result["hit_rate"] >= 0.9, result["misses"]


def test_case_file_is_plain_json_list() -> None:
    from src.product.routing_eval import DEFAULT_CASES_PATH

    raw = json.loads(DEFAULT_CASES_PATH.read_text(encoding="utf-8"))
    assert isinstance(raw, list)
    assert all("message" in entry and "expect" in entry for entry in raw)


# --------------------------------------------------------------------------- #
# ContextBuilder switch
# --------------------------------------------------------------------------- #

def _builder():
    from src.agent.tools import ToolRegistry
    from src.product.context import ContextBuilder
    from src.product.resources.memory import WorkspaceMemory
    from src.product.tool_policy import ToolPolicy
    from src.config.accessor import get_env_config

    return ContextBuilder(ToolRegistry(policy=ToolPolicy.from_config(get_env_config())), WorkspaceMemory())


def test_flag_off_keeps_the_flat_catalog(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("VT_SKILL_ROUTER", raising=False)
    builder = _builder()
    block = builder._skill_block("my backtest failed with a data error")
    assert block == builder.skills_loader.get_descriptions()


def test_flag_on_routes_and_says_why(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("VT_SKILL_ROUTER", "1")
    block = _builder()._skill_block("my backtest failed with a data error")
    assert "Skills matched for this turn" in block
    assert "backtest-diagnose" in block
    assert "[" in block  # reasons are rendered inline


def test_routing_shrinks_the_prompt(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("VT_SKILL_ROUTER", "1")
    builder = _builder()
    flat = builder.skills_loader.get_descriptions()
    routed = builder._skill_block("help me price an option and compute the greeks")
    assert len(routed) < len(flat)


def test_empty_message_falls_back_to_the_flat_catalog(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("VT_SKILL_ROUTER", "1")
    builder = _builder()
    assert builder._skill_block("") == builder.skills_loader.get_descriptions()


def test_routing_failure_falls_back_instead_of_raising(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("VT_SKILL_ROUTER", "1")
    builder = _builder()

    def boom(*_args, **_kwargs):
        raise RuntimeError("router exploded")

    monkeypatch.setattr("src.product.routing.build_catalog", boom)
    assert builder._skill_block("anything") == builder.skills_loader.get_descriptions()


def test_routed_catalog_still_lets_the_model_load_any_skill(monkeypatch: pytest.MonkeyPatch) -> None:
    """Routing narrows the prompt, not the capability: load_skill is unrestricted."""
    monkeypatch.setenv("VT_SKILL_ROUTER", "1")
    builder = _builder()
    block = builder._skill_block("price an option")
    assert "still loads any skill" in block
    assert builder.skills_loader.get_content("trade-journal").strip()
