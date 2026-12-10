# 02 — Parity matrix

Minara capability → what Omega has today → decision → phase. Decisions are **build**, **wire**
(mechanism exists, needs generalising/exposing), **adopt-wording** (take the vocabulary, not the code),
or **skip** (deliberate, see `05`).

| # | Minara capability | Omega today | Decision | Phase |
|---|---|---|---|---|
| 1 | Deterministic L0 skill router with reasons | `get_descriptions()` flat injection, 20,616 chars/turn | **build** (done in `src/product/routing.py`) → **wire** into `product/context.py` | P1 |
| 2 | Four permission tiers at dispatch, fail-closed | `is_readonly` flag + deny-prefix policy; brokers gated separately | **build** (done in `src/product/permissions.py`) → **wire** into `ToolRegistry.check_policy` | P1 |
| 3 | Preview → consent → execute for every state change | `ask_user` tool; preview only on broker orders | **build** the envelope + client card; reuse for broker path | P1–P2 |
| 4 | Consent grants with scope, expiry, revoke | broker `mandate/` only | **build** a general grant store beside mandates | P2 |
| 5 | Per-turn audit (route, tools, tier, verdict, refusal) | live actions only (`src/live/audit.py`) | **build** `src/product/audit.py` + FTS-ish query | P1 |
| 6 | Docs as an agent surface (`llms.txt`, `.md`, docs MCP, `ask=`) | none; 110 KB README + 10 guides | **build** `guides/` → served markdown + MCP tool | P3 |
| 7 | Structured agent API (`/v1/…` with `background` + `requestId`, status polling) | 28 route modules, undocumented for machines | **wire** a documented `/v1` contract + OpenAPI export | P3 |
| 8 | Personalization as named, toggleable modules | memory hierarchy + `MEMORY.md`, no UI module tree | **wire** named injectors over existing stores | P2 |
| 9 | Workspace invariant ("everything can be opened and checked") | `runs/`, artifacts, research artifacts, file tools with roots | **adopt-wording** + one inspector route | P2 |
| 10 | Automations: trigger / steps / delivery + permission ladder | `scheduling/` kernel + `scheduled_research/` playbooks + 36 channels | **wire** a typed schema + ladder UI | P2 |
| 11 | Autopilot (unattended strategy execution, paper/live split) | `autopilot_tool.py` is a research-goal bridge; live brokers exist | **build** a paper-first autopilot profile model | P4 |
| 12 | Strategy Studio: describe → code → backtest → optimise → paper → deploy, with versions | `strategy_discovery/`, `strategy_store/`, backtest engines, `strategy_adaptation_routes` | **wire** an authoring flow + versioning UI, no new DSL | P4 |
| 13 | Benchmark page (every decision, incl. losses) | runs, journal, paper trades — no projection | **build** a read-only projector + page | P3 |
| 14 | News Copilot (headline → Long/Short/Wait + horizon) | `stock_news_tool`, `sentiment_tool`, news guides | **build** a news-signal surface over existing news tools | P4 |
| 15 | Voice | channels are text; no TTS/STT | **skip** for now (P5 candidate) | P5 |
| 16 | Sub-wallets per venue | brokers + portfolio exist; no sub-wallet model | **skip** (custody-shaped) | — |
| 17 | Strategy marketplace + creator earnings | none | **skip** (securities + scale) | — |
| 18 | Custodial wallet, 19 chains, on-ramp | broker MCP + local keys, no custody | **skip** (non-goal) | — |
| 19 | x402 pay-per-call | none | **skip** (needs a wallet) | — |
| 20 | Two currencies of usage metering | none (local-first) | **adapt**: a per-turn *budget*, not a price list | P5 |

## Reading the matrix

- Rows 1–5 are the **harness spine**. They are cheap, testable in isolation, and every later row
  depends on them being right. Do not start row 12 before row 2 is enforced.
- Rows 6–9 are **legibility**: they change how agents and search engines see Omega without changing
  behaviour. Highest value per unit of risk in the whole plan.
- Rows 10–14 are **product depth**: each one turns an existing engine into a surface a user can
  operate without reading code.
- Rows 15–20 are **deliberate omissions**, with one adaptation (budget) that keeps the useful half of
  Minara's metering idea inside a local app.
