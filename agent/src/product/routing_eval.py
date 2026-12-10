"""Router evaluation: does the L0 catalog put the right skill in front of the model?

The router is only worth defaulting on if it can be measured. This module loads a
fixed case set (message → acceptable skills) and reports hit@k, plus the misses
so the next tuning pass is a list, not a guess.

Usage::

    .venv/bin/python -m src.product.routing_eval            # from agent/
    .venv/bin/python -m src.product.routing_eval --k 3

The case file is plain JSON so it can be extended without touching code::

    [{"message": "...", "expect": ["backtest-diagnose"], "note": "optional"}]

A case counts as a hit when **any** expected skill appears in the top ``k``.
Expectations are deliberately plural where several skills are defensible — the
router is a pre-filter, not an oracle.
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable, Optional, Sequence

from src.product.routing import RouterSkill, TurnContext, build_catalog

__all__ = ["Case", "load_cases", "evaluate", "DEFAULT_CASES_PATH", "main"]

DEFAULT_CASES_PATH = Path(__file__).resolve().parents[2] / "evals" / "router_cases.json"


@dataclass(frozen=True)
class Case:
    """One evaluation case.

    Attributes:
        message: The user message to route.
        expect: Skill ids, any one of which is an acceptable answer.
        note: Optional explanation of why those skills are acceptable.
    """

    message: str
    expect: tuple[str, ...]
    note: str = ""


def load_cases(path: Optional[Path] = None) -> list[Case]:
    """Load cases from JSON.

    Args:
        path: Case file; defaults to ``agent/evals/router_cases.json``.

    Returns:
        Parsed cases.
    """
    source = Path(path) if path is not None else DEFAULT_CASES_PATH
    raw = json.loads(source.read_text(encoding="utf-8"))
    cases: list[Case] = []
    for entry in raw:
        message = str(entry["message"])
        expect = entry.get("expect") or []
        if isinstance(expect, str):
            expect = [expect]
        cases.append(Case(message=message, expect=tuple(str(e) for e in expect), note=str(entry.get("note", ""))))
    return cases


def evaluate(
    skills: Sequence[RouterSkill],
    cases: Iterable[Case],
    *,
    k: int = 5,
    include_dropped: bool = False,
) -> dict[str, Any]:
    """Compute hit@k over a case set.

    Args:
        skills: The skill corpus.
        cases: Cases to run.
        k: How many catalog entries count as "in front of the model".
        include_dropped: Include dropped skills in the ranking (they are not in
            the real catalog, so this is off by default).

    Returns:
        ``{"k", "cases", "hits", "hit_rate", "misses": [{"message", "expect", "got"}...]}``.
    """
    cases = list(cases)
    hits = 0
    misses: list[dict[str, Any]] = []
    for case in cases:
        catalog = build_catalog(skills, TurnContext(message=case.message), include_dropped=include_dropped)
        ranked = [entry.skill.id for entry in catalog if entry.active][:k]
        if any(expected in ranked for expected in case.expect):
            hits += 1
        else:
            misses.append({"message": case.message, "expect": list(case.expect), "got": ranked})
    total = len(cases)
    return {
        "k": k,
        "cases": total,
        "hits": hits,
        "hit_rate": (hits / total) if total else 0.0,
        "misses": misses,
    }


def main(argv: Optional[Sequence[str]] = None) -> int:
    """CLI entry point.

    Args:
        argv: Arguments; defaults to ``sys.argv[1:]``.

    Returns:
        Process exit code: 0 when hit@k ≥ the threshold, 1 otherwise.
    """
    parser = argparse.ArgumentParser(description="Evaluate the skill router")
    parser.add_argument("--k", type=int, default=5)
    parser.add_argument("--cases", type=Path, default=None)
    parser.add_argument("--threshold", type=float, default=0.9)
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args(argv)

    from src.product.resources.skills import SkillsLoader

    loader = SkillsLoader()
    skills = [RouterSkill.from_skill(skill) for skill in loader.skills]
    result = evaluate(skills, load_cases(args.cases), k=args.k)

    print(f"skills={len(skills)} cases={result['cases']} hit@{result['k']}={result['hit_rate']:.2f}")
    if args.verbose or result["hit_rate"] < args.threshold:
        for miss in result["misses"]:
            print(f"  MISS {miss['message'][:70]!r}")
            print(f"       expected one of {miss['expect']}, got {miss['got'][:5]}")
    return 0 if result["hit_rate"] >= args.threshold else 1


if __name__ == "__main__":  # pragma: no cover - CLI
    sys.exit(main())
