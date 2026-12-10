# Omega AI — harness parity plan (Minara-shaped, Omega-owned)

Status: **plan + first slice implemented**. Written 2026-12-07 against Omega AI at commit
`0c200d11`, using the Minara research corpus in
[`/home/omega/Projects/rook-ai/specs/research/minara-ai/`](../../../rook-ai/specs/research/minara-ai/COLLECTED.md)
(product docs, 634 harness doc pages, the MIT skill pack and the MIT CLI source).

## The thesis in one paragraph

Omega AI already has the hard, unglamorous half of a Minara-class product: 91 skill packs, 112 tools,
a fail-closed mandate gate over six live brokers, a prompt-injection scanner, a memory system, a
scheduler, 36 channel adapters, deterministic backtests and a real chart workspace. What it lacks is
the **harness layer** that makes those parts feel like one agent — deterministic routing, permission
tiers with a preview→consent→execute contract, a per-turn audit, a documented agent surface, and a
public proof page. Minara did not win by having a better model or more tools; it won by making a
smaller capability set legible, gated and inspectable. This plan buys that layer and refuses the
parts of Minara that would break Omega's local-first, user-authorizes-everything contract.

## Files

| File | What it decides |
|---|---|
| [`01-where-omega-stands.md`](01-where-omega-stands.md) | Measured audit of the repo: what exists, with paths and line counts, and the six structural gaps. |
| [`02-parity-matrix.md`](02-parity-matrix.md) | Minara capability → Omega today → decision (build / wire / skip) → phase. |
| [`03-plan.md`](03-plan.md) | Phased delivery: tasks, files touched, acceptance tests, effort, sequencing. |
| [`04-contracts.md`](04-contracts.md) | The interfaces to freeze: tiers, confirm envelope, consent grants, router scores, audit row, docs surface, agent API, memory modules, benchmark projector. |
| [`05-risks-and-non-goals.md`](05-risks-and-non-goals.md) | What not to copy, and the failure modes each guard exists to prevent. |

## What is already built (this pass)

| Module | What it does | Tests |
|---|---|---|
| [`agent/src/product/permissions.py`](../../agent/src/product/permissions.py) | Four permission tiers, fail-closed classification, payload-bound consent grants, the allow/preview/deny ladder, and the preview envelope the model is not allowed to see. | [`agent/tests/test_omega_permissions.py`](../../agent/tests/test_omega_permissions.py) — 20 tests |
| [`agent/src/product/routing.py`](../../agent/src/product/routing.py) | The deterministic L0 catalog: scores, reasons, negative keywords, env/toolset/platform conditions, co-activation, body budget with shedding, deterministic ordering. | [`agent/tests/test_omega_routing.py`](../../agent/tests/test_omega_routing.py) — 20 tests |
| [`agent/src/product/audit.py`](../../agent/src/product/audit.py) | Append-only per-turn JSONL audit with redaction and the three queries the desk needs: refusals, cap bindings, by-symbol. | [`agent/tests/test_omega_audit.py`](../../agent/tests/test_omega_audit.py) — 12 tests |
| [`agent/src/product/routing_eval.py`](../../agent/src/product/routing_eval.py) + [`agent/evals/router_cases.json`](../../agent/evals/router_cases.json) | 40-case router eval. **hit@5 = 1.00** (0.97 before one bilingual skill got English keywords). | [`agent/tests/test_omega_router_wiring.py`](../../agent/tests/test_omega_router_wiring.py) — 6 tests |

The router is now **wired behind `VT_SKILL_ROUTER=1`** in `agent/src/product/context.py`
(`_skill_block`), falling back to the flat catalog on any error. The tier gate and the audit writer are
**not yet called from the loop** — that is P1.2, the one change that touches `src/kernel/loop.py`.

Measured with the flag on: a routing turn carries **3,871 chars** where the flat catalog costs **20,616**
(5.3×). Regression check: the 1,023 existing tests in the skills / prompt / tool-loading / strategy-routing
files all still pass.

Run them with:

```sh
uv pip install --python .venv/bin/python pytest   # one-time
.venv/bin/python -m pytest agent/tests/test_omega_permissions.py agent/tests/test_omega_routing.py -q
```

## The numbers that motivate the plan

- The current skill catalog is injected **flat, every turn: 20,616 characters (~5,000 tokens)** for
  91 skills, before the model reads a single tool schema. Routed, a turn should carry ~2–4 KB and say
  why each entry is there.
- `agent/src/tools/` is **135 files / 53,782 lines** with no per-call tier gate; the only gated path is
  the broker order path (`src/live/order_guard.py`). Everything else relies on `is_readonly` flags and
  a deny-prefix list.
- The API surface is **28 route modules / 13,448 lines**, none of it documented for agents (no
  `llms.txt`, no `/docs/*.md`, no MCP docs server, no OpenAPI description in the repo).
- Audit exists for live actions only (`src/live/audit.py`); there is no per-turn record of route,
  tools, tier, verdict and refusal reason.

## Sequencing rule

Distribution before depth, and contracts before wiring. Phase 1 ships the harness spine behind flags;
nothing user-visible changes until Phase 2. Every phase ends with a test that fails if the behaviour is
removed, and no phase adds custody, a broker write path, or a second source of truth for money.
