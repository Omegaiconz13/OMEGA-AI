# 01 — Where Omega AI stands

Measured against the repo at `0c200d11`, not against the README. Line counts are `*.py` under each
directory; "exists" means there is working code with tests, "partial" means the mechanism is present
but not generalised.

## 1.1 What is genuinely strong

| Area | Evidence | Why it matters for Minara parity |
|---|---|---|
| **Skill packs** | `agent/src/skills/` — **91** `SKILL.md` packages, loaded by `src/product/resources/skills.py`, user skills in `~/.vibe-trading/skills/user`, plus `save_skill` / `patch_skill` tools | This is Minara's skill model already: declarative markdown, progressive disclosure, user-extensible. Parity is a *router*, not a rewrite. |
| **Tool breadth** | `agent/src/tools/` — **135 files, 53,782 lines**, 112 registered tools | More finance surface than Minara documents (Alpha Zoo, 13 backtest engines, quantlib, options, factors). |
| **Live-order gate** | `agent/src/live/order_guard.py` + `registry.py` + `mandate/` + `halt.py` + `audit.py` — mandate-bound, fail-closed, kill switch, per-decision audit, six brokers (Robinhood, Alpaca, Binance, Dhan, Futu, IBKR) | Stronger than Minara's published description for broker orders. This is the pattern to generalise, not replace. |
| **Prompt-injection defence** | `agent/src/security/scanner.py` — conservative pattern scan that *annotates* rather than rewrites external content | Exactly Minara's "text in a document is not approval" stance, already implemented. |
| **Memory** | `agent/src/memory/` — 8 modules: hierarchy (opt-in via `VT_MEMORY_HIERARCHY`), consolidation, compression, lifecycle, search index, semantic links, `MEMORY.md` | Comparable to Minara's four stores; missing the *named, toggleable* personalization surface. |
| **Scheduling** | `agent/src/scheduled_research/` (executor, playbooks, proposals, verdict, store) + `agent/src/scheduling/` (kernel, triggers, registry, system jobs) | This is Minara's Automation product, roughly. It needs a schema and a UI ladder, not a new engine. |
| **Channels** | `agent/src/channels/` — **36 files**, Telegram, Discord, Slack, Feishu, QQ, WeChat, Matrix, Teams, Signal, email, webhook-ish adapters | Minara has 3 delivery channels. Omega already beats it; the gap is *exposing* them as automation delivery targets. |
| **Research + proof artifacts** | `research_lab/`, `research_artifacts/`, `hypotheses/`, `strategy_discovery/`, `strategy_store/`, `journal/`, `paper trade`, `runs` | The raw material for a "Benchmark"-style public proof page exists as run records. |
| **API surface** | `agent/src/api/` — **28 route modules, 13,448 lines**, FastAPI, plus `mcp_server.py` and a CLI | Enough to publish an agent-facing contract; today none is documented for machines. |
| **Frontend** | 26 pages, 12 locales, Vela charts + PineTS, PWA | The desk UI exists; the missing pages are Marketplace-like surfaces and Benchmark. |

## 1.2 The six structural gaps

These are the things that make Omega feel like *tools* rather than *an agent*, in the order that
matters.

### Gap 1 — No routing (the model is asked to choose from everything, every turn)

`src/product/context.py:213` injects `skills_loader.get_descriptions()` — 20,616 chars for 91 skills —
into the system prompt on every turn. There is no scoring, no negative routing, no condition-based
dropping, no record of why a skill appeared, no budget with shedding. Minara's L0 router exists
precisely because "the model is the only expensive step, so it is the only step that should be
undecided".

**Built in this pass:** `agent/src/product/routing.py` + 25 tests.

### Gap 2 — No general permission tiers

`BaseTool` carries `is_readonly`, `repeatable`, `deterministic`, `invalidates_readonly_cache`. The
registry enforces a deny-prefix list and a bash policy (`src/product/tool_policy.py`). Brokers are
gated by the mandate. **Everything else — file writes, strategy deployment, schedule creation,
credential changes, script execution — has no per-call confirm contract.** There is an `ask_user`
tool, but nothing structural stops a model from writing files or deploying a strategy without one.

**Built in this pass:** `agent/src/product/permissions.py` + 20 tests (tiers, payload-bound grants,
fail-closed default, manual-only denial on autonomous turns, preview envelope).

### Gap 3 — No per-turn audit

`src/live/audit.py` records live actions. There is no `audit` row for ordinary turns: route, skills
activated, tool calls, tier, verdict, refusal reason, duration. Consequences: "why was this refused?",
"how often did the cap bind?", "which symbols hit limits?" cannot be asked of the system at all.

### Gap 4 — Nothing is documented for agents

No `llms.txt`, no `/docs/*.md`, no docs MCP server, no published OpenAPI for the FastAPI app. Every
capability in the repo is invisible to a coding agent unless a human reads 110 KB of README. Minara's
docs are why the corpus in `rook-ai/specs/research/minara-ai/` exists; Omega has better raw material
and no surface.

### Gap 5 — No consent artifacts beyond brokers

The mandate is a good model (`agent/src/live/mandate/`) but it is broker-specific. There is no
general consent grant for "let this schedule run analysis unattended", "let this workflow write
reports", "let this strategy deploy", with an expiry, a scope, and a revoke path.

### Gap 6 — No public proof

Minara's cheapest trust artifact is its Benchmark tab: real strategies, every decision, losses
included. Omega has the records (`runs/`, journal, paper trades) and no page that projects them.

## 1.3 What Omega should *not* copy, in one line each

Custody and wallet keys (Omega's gate exists to keep the user's broker relationship theirs); the Pine
Runtime DSL (Vela + PineTS is the chart story, a second DSL is a decade of maintenance); the strategy
marketplace with creator payouts (securities questions Omega does not need); four currencies of
credits (plan credits, extra credits, Sparks, bonus Sparks) inside a local-first app; generated
executable strategies deployed to live capital.

Detail and rationale: [`05-risks-and-non-goals.md`](05-risks-and-non-goals.md).
