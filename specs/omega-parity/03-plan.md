# 03 — Plan

Five phases. Each is independently shippable, ends with a test that fails if the behaviour is removed,
and adds no custody, no new DSL, and no second source of truth for money. Order is **value per unit of
risk**, not ambition: contracts → spine → legibility → depth → polish.

Effort is given in focused days for one engineer who knows the repo.

---

## P0 — Contracts and audit (done / 1 day)

**Status:** the two pure modules and their tests are in. Nothing is wired yet.

| Task | Files | State |
|---|---|---|
| Permission tiers + confirm ladder + consent grants | `agent/src/product/permissions.py`, `agent/tests/test_omega_permissions.py` | ✅ 20 tests |
| Deterministic router + catalog rendering | `agent/src/product/routing.py`, `agent/tests/test_omega_routing.py` | ✅ 25 tests |
| Freeze the wire formats | [`04-contracts.md`](04-contracts.md) | ✅ |
| Audit row schema decision | `04-contracts.md` §5 | ✅ (implementation in P1) |

**Acceptance:** `pytest agent/tests/test_omega_permissions.py agent/tests/test_omega_routing.py -q` is
green, and both modules import with stdlib only.

---

## P1 — Harness spine, behind flags (4–6 days)

Status: **1.1, 1.3 (module) and 1.4 done.** 1.2 — the tier gate at dispatch — is the remaining piece and
the one that touches `src/kernel/loop.py`, so it is deliberately its own change with its own tests.

Nothing user-visible changes except a new server-side confirm card for non-broker state changes.

### 1.1 Router into the context builder — ✅ done behind `VT_SKILL_ROUTER`

- `agent/src/product/context.py`: `_skill_block(user_message)` replaces the flat
  `get_descriptions()` call with `build_catalog(...)` + `render_catalog(...)`, falling back to the flat
  list on any error or an empty message. Tests: `agent/tests/test_omega_router_wiring.py` (6).
- `RouterSkill.from_skill()` over the existing 91 packages; no skill file changes required (frontmatter
  keys are optional).
- Turn context from what the loop already knows: message, stage (from the goal/route if present),
  asset class (symbol lookup), `signal_source` (`cron` for scheduled runs, `autopilot` for autopilot),
  `platform=sys.platform`, `env` = configured env names, `toolsets` = the turn's allowed sets.
- Flag: `VT_SKILL_ROUTER=1` (default **off** until the eval in 1.4 passes).

**Measured:** with the flag on, "my backtest for AAPL keeps failing with a data error" renders 6 skills
in **3,871 chars vs 20,616 flat** (5.3× smaller); "price an option" is smaller still. Determinism is
covered by `test_catalog_is_deterministic`.

**Still open:** the golden snapshot over 10 fixed messages (cheap, do it with the tier gate work).

### 1.2 Tier gate at dispatch

- `agent/src/product/tool_policy.py`: `ToolRegistry.check_policy` gains a second stage —
  `classify_tier(tool)` cached per tool name, then `gate(...)` with the turn's `TurnSource` and the
  session's grants.
- `agent/src/kernel/loop.py` / `src/agent/loop_driver.py`: when the verdict is `PREVIEW`, emit a
  `pending_action` event on the sink instead of calling the tool, store the envelope in the run state,
  and hand the model `strip_for_model(envelope)` as the tool result.
- `agent/src/api/state.py`: add `POST /api/actions/{id}/approve` and `/deny`; approve mints a grant via
  `grant_for(...)` and re-dispatches the *stored* payload (never a re-serialised one).
- The broker path keeps `LiveOrderGuardTool` as the final authority — the tier gate runs before it, and
  the mandate check still decides.
- Flag: `VT_TIER_GATE=1`.

**Acceptance:** a test that dispatches `write_file` without a grant gets a preview and **zero**
filesystem writes; approving the stored envelope writes the file exactly once; changing a byte of the
payload between preview and approve yields a deny; an autopilot turn calling `withdraw_*` is denied
with `manual_only_autonomous` and the broker is never called (mock asserts no call).

### 1.3 Per-turn audit — ✅ module done, loop wiring pending

- `agent/src/product/audit.py`: append-only JSONL at `<runs>/audit/<date>.jsonl`, one row per tool call
  plus one per turn, schema in `04-contracts.md` §5. `redact()` drops secret-shaped keys, bulky payloads
  and long strings; a failed write returns `False` and never raises into the turn.
- Tests: `agent/tests/test_omega_audit.py` (12). **Not yet called from the loop** — that lands with 1.2,
  because the tier verdict is the interesting field in the row.
- Query helpers: `refusals(since)`, `cap_bindings(since)`, `by_symbol(symbol)`.
- Reuse the existing live audit writer for `live_action` rows so there is one file format, two sources.

**Acceptance:** replaying a recorded turn reproduces the same rows; a refused call appears with
`blocked=true` and a `reason_code`; no row contains an API key or a full address (redaction test).

### 1.4 Router eval before default-on — ✅ gate met on the shipped set

- `agent/src/product/routing_eval.py` + `agent/evals/router_cases.json`: **40 cases**, hit@k reported
  with misses; CLI: `.venv/bin/python -m src.product.routing_eval --verbose`.
- **Result: hit@5 = 0.97 → 1.00** after one fix, a `keywords:` line added to
  `skills/regulatory-knowledge/SKILL.md` (its description is Chinese, so an English query could not match
  it — the general lesson for the ~30 bilingual skills).
- Caveat: the case set is ours. Treat 1.00 as a floor and extend the set to 100 cases before the flag is
  defaulted on in a release.

---

## P2 — Consent, personalization, automations (5–7 days)

### 2.1 General consent grants

- `agent/src/product/consent.py` beside `live/mandate/`: create / list / revoke / show, scopes
  (`tool`, `toolset`, `schedule`, `workflow`), expiry, `source=user`, revoke-on-halt.
- UI: Settings → Safety → Active approvals, with expiry and a revoke button; also shown in the run view.
- Rules: a grant is created only by an HTTP handler bound to an authenticated user action; the model
  has no tool that mints one; `halt` revokes all.

**Acceptance:** revoking a grant mid-session makes the next matching call preview; a schedule that
creates a grant records the user id and the request id; no grant survives `halt`.

### 2.2 Personalization modules

Named injectors over the existing memory stores, each individually toggleable and inspectable:

| Module | Backing store | Default |
|---|---|---|
| Trading summary | portfolio + paper trades | on |
| Linked accounts | brokers/portfolio imports | on |
| Custom instructions | `MEMORY.md` `## Preferences` | on |
| Tags | memory entities | on |
| Long-term memories | memory entries (`user`/`project`/`reference` categories) | on |
| Trading memory | journal + paper trades | on |
| Behavior memory | session events (new, thin) | off until P4 |

Every module renders through one function so "why did it say that?" is answerable by turning one off.

**Acceptance:** a snapshot test shows each module's contribution separately; disabling one changes the
prompt only in that block; the prompt stays within budget.

### 2.3 Automations schema + ladder

- `agent/src/scheduled_research/models.py`: add a typed `Trigger` / `Step` / `Delivery` union matching
  `04-contracts.md` §6 (schedule, calendar, once, manual, price-cross, price-hold, wallet-event).
- `check-condition` steps must be deterministic — enforce in the type system, not by convention.
- Permission ladder in the UI and the API: **Test → Confirm each → Confirm plan**. No hands-off level.
  Test writes nothing (the existing proposals path already separates them).
- Delivery reuses `channels/registry.py`, so 36 transports become available without new adapters.

**Acceptance:** a "weekdays 09:00, fetch bars, check condition, draft plan, notify" plan runs with
`Test` producing a described future run and **zero** journal rows; `Run once` produces exactly one row
with `source=scheduled`; a blocked step still writes an audit row.

---

## P3 — Legibility and proof (4–5 days)

### 3.1 Docs as an agent surface

| Route | Content |
|---|---|
| `GET /llms.txt` | curated index: what Omega is, the routes, one line per doc, links to `.md` |
| `GET /docs/<slug>.md` | rendered from `guides/*.md` (single source, no duplication) |
| `GET /openapi.json` | FastAPI's schema, finally published |
| MCP tool `search_docs` | same corpus, for Claude Desktop / OpenClaw / Hermes |
| `GET /docs/<slug>.md?ask=&goal=` | optional; synthesised answer with excerpts |

**Acceptance:** `curl -s localhost:PORT/llms.txt` returns markdown with a working link per guide;
`curl -sI /docs/mcp.md` shows `text/markdown`; the MCP server lists `search_docs`; the OpenAPI export
validates.

### 3.2 Documented agent API

- `/v1/backtest`, `/v1/check-plan` (risk/limits verdict for a proposed plan), `/v1/quote`,
  `/v1/journal`, `/v1/runs/{id}`, with `background: true` + client `requestId` idempotency and a status
  endpoint (`04-contracts.md` §7).
- Structured output over prose: a plan endpoint returns the object the executor consumes, not a
  paragraph.
- No auth beyond an optional local token; rate limit per IP; **no model calls** on these routes, so
  there is no cost surface.

**Acceptance:** two identical `POST`s with the same `requestId` produce one run; `GET` by server or
client id both resolve; a bad payload returns the same error envelope as the UI.

### 3.3 Benchmark page

- `agent/src/product/benchmark.py`: a **pure projection** over runs + journal + paper trades.
  No new store — a benchmark that is a function of the audit log cannot be faked.
- Page: labelled "paper only, not investment advice" at the top and in every export; every decision,
  including refusals and losses; source and window on every number.
- API: `GET /v1/benchmark`.

**Acceptance:** the page's numbers reconcile exactly with the journal export (a test asserts equality);
removing one row changes the page.

---

## P4 — Depth: autopilot, studio, news (8–12 days)

- **Autopilot profiles:** `paper_only: true` default; one strategy per profile; caps (max loss/trade,
  daily loss, trades/day, no-entry windows); every action lands in the audit and the journal; live path
  still requires a mandate. Mirror Minara's "quiet stretches are discipline" copy in the empty states.
- **Strategy Studio flow:** describe → generated `signal_engine.py` → read the code → backtest →
  metrics → optimise (with a train/test split or no optimiser) → paper → deploy-to-paper. Versioning
  on `strategy_store/`, diff view, "generated code is a starting point" copy near the deploy button.
- **News signals:** a `news_signal` object (asset, direction, confidence, horizon, sources, timestamp)
  computed from `stock_news_tool` + `sentiment_tool`; shown on the asset page; **no auto-trade**.
- **Behavior memory:** session events → insights with confirm/dismiss/feedback, feeding §2.2.

**Acceptance:** autopilot in paper mode cannot reach a broker tool (tier test proves it); an optimiser
run without a train/test split is refused by the API; a news signal always carries ≥ 1 source URL and a
horizon; dismissing an insight stops it resurfacing.

---

## P5 — Polish and optional (as needed)

- Per-turn **budget** (not price list): token + tool-call ceilings per playbook, surfaced in the run
  view. This is the useful half of Minara's metering inside a local app.
- Voice in/out via the existing channels (opt-in, local TTS first).
- Marketplace = "publish, don't sell": read-only published runs, import by URL, no payouts.

---

## Definition of done (every phase)

- `uv run --python .venv/bin/python pytest agent/tests -q` green; new behaviour has a test that fails
  when removed.
- `agent/src/product/permissions.py` and `routing.py` stay dependency-free and deterministic.
- Any new user-visible claim about safety links to the test or the contract section that proves it.
- `guides/` updated, and (from P3) the same text served at `/docs/<slug>.md` — one source, two surfaces.
- No new runtime dependency without a written reason in the PR body.

## Sequencing notes

- P1 before P2: a consent grant with no tier gate is decoration.
- P3 before P4: legibility is cheaper than depth and makes P4 look credible.
- P4's autopilot is the one item where the failure mode is money. It ships paper-only, and the live
  path is not built in this plan at all.
