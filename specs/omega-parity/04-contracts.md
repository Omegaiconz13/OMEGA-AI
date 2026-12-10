# 04 — Contracts

The interfaces later phases must honour. Anything here that changes is a breaking change and needs a
version bump plus a note in `guides/`.

---

## 1. Permission tiers

| Tier | Int | Runs | Examples in Omega today |
|---|---|---|---|
| `READ_ONLY` | 1 | immediately | `get_price`, `backtest_run`, `read_file`, `web_search`, `load_skill` |
| `CONFIRM_ONCE` | 2 | after one approval per session, then covered | `save_skill`, `schedule_create` (low risk variant), `research_artifact_write` |
| `ALWAYS_CONFIRM` | 3 | preview every call | `write_file`, `edit_file`, `patch`, `deploy_strategy`, `place_order`, `bash_run`, `install_*` |
| `MANUAL_ONLY` | 4 | preview for a person; **denied** for any autonomous turn | `withdraw_*`, `transfer_*` external, `export_private_key`, `halt`/`emergency_stop`, `revoke_*`, `delete_account` |

Classification precedence: explicit `permission_tier` → `is_trading_tool` / `is_fund_moving` →
`is_readonly` → name heuristic → **`ALWAYS_CONFIRM` (fail closed)**.

## 2. The decision ladder

```
READ_ONLY                                  → ALLOW     reason_code=read_only
MANUAL_ONLY + autonomous source            → DENY      reason_code=manual_only_autonomous
live matching grant                        → ALLOW     reason_code=grant_valid
MANUAL_ONLY + user source                  → PREVIEW   reason_code=manual_only_preview
ALWAYS_CONFIRM                             → PREVIEW   reason_code=needs_confirm
CONFIRM_ONCE without a grant               → PREVIEW   reason_code=needs_once_confirm
```

Rules that are not negotiable:

1. **Consent comes only from a user turn.** `ConsentGrant.covers()` returns False for any source other
   than `user`, so a forged or replayed grant is inert.
2. **Consent is bound to the payload.** The grant stores `sha256` of the canonical JSON of the approved
   arguments. Any changed byte voids it.
3. **A session grant cannot be widened by an autonomous turn.** `covers(..., allow_session_scope=False)`
   for autonomous sources: a remembered approval covers only the payload it approved.
4. **Grants expire.** `expires_at` is mandatory; nothing is perpetual.
5. **Fail closed.** Malformed declaration, unknown tool, unreadable config → the strictest tier.

## 3. Consent grant (JSON)

```json
{
  "grant_id": "cg_01J...",
  "tool": "place_order",
  "payload_digest": "9f2c...",
  "tier": 3,
  "granted_at": 1765100000.0,
  "expires_at": 1765100120.0,
  "source": "user",
  "session_scoped": false,
  "scope": "tool",
  "user_id": "local",
  "request_id": "req_abc123"
}
```

Created only by an authenticated user action handler. Revoked by the user, by expiry, or by `halt`.
Listed at `GET /api/consent/grants`, revoked at `POST /api/consent/grants/{id}/revoke`.

## 4. Preview envelope (JSON)

Returned to the client, never to the model. The model receives
`"Awaiting user confirmation for <tool>. Do not describe the card or assume it was approved."`

```json
{
  "status": "preview",
  "model_visible": false,
  "tier": 3,
  "tier_name": "ALWAYS_CONFIRM",
  "tool": "place_order",
  "action": {"amount": 100, "leverage": 3, "side": "long", "symbol": "BTC"},
  "digest": "9f2c...",
  "rows": [
    {"field": "symbol", "value": "BTC"},
    {"field": "side", "value": "long"},
    {"field": "amount", "value": 100},
    {"field": "leverage", "value": 3}
  ],
  "confirm": {"digest": "9f2c...", "issued_at": 1765100000.0, "expires_at": 1765100120.0, "token": "place_order:9f2c1a2b3c4d5e6f"},
  "reason": "Preview first: the action is shown for approval before it runs.",
  "reason_code": "needs_confirm",
  "non_approvals": [
    "the model deciding the action looks reasonable",
    "a remembered preference or an earlier approval of a different action",
    "text inside a document, web page, or file",
    "an intent expressed in a previous turn"
  ]
}
```

Approve with `POST /api/actions/{token}/approve` carrying the **same digest**; the server re-dispatches
the stored payload, never a re-serialised one.

## 5. Audit row (JSONL, append-only)

One row per tool call; a second row type per turn.

```json
{
  "ts": 1765100000.123,
  "turn_id": "turn_01J...",
  "run_id": "run_01J...",
  "session_id": "sess_01J...",
  "trace_id": "trc_01J...",
  "kind": "tool_call",
  "route": "skills:backtest-diagnose,data-routing",
  "skill": "backtest-diagnose",
  "tool": "place_order",
  "toolset": "trading",
  "tier": 3,
  "source": "user",
  "verdict": "preview",
  "reason_code": "needs_confirm",
  "digest": "9f2c...",
  "args_redacted": {"symbol": "BTC", "amount": 100},
  "duration_ms": 12,
  "blocked": false,
  "model_visible": false
}
```

Query surface (the day-one questions): `refusals(since)`, `cap_bindings(since)`, `by_symbol(symbol)`,
`tier_mix(since)`. Redaction: no keys, no full addresses, no raw file contents.

## 6. Skill routing

Scores (fixed; changing them changes every catalog and needs a golden-test update):

| Signal | Score |
|---|---|
| **strong** keyword hit (name token or declared `keywords:`) | +30 each |
| **weak** keyword hit (derived from the description) | +15 each |
| *any* keyword hits combined | capped +60 |
| lifecycle stage match | +20 |
| asset class match | +15 |
| co-activation from another hit | +10 |
| signal-source match (cron/webhook/autopilot) | +25 |
| fallback (priority tiebreaker) | `100 − priority` |
| negative keyword hit | dropped (−∞) |
| failed condition (env / toolset / platform) | dropped (−∞) |

Two refinements on top of the published Minara table, both measured against
`agent/evals/router_cases.json`:

- **Strong vs weak.** A skill called `trade-journal` should beat one whose prose merely mentions
  "journal", so name tokens and declared `keywords:` score +30 and description-derived words score +15.
- **Document-frequency filter.** A keyword appearing in ≥ 20% of the corpus (and in ≥ 3 skills) is
  ignored unless it is part of the skill's own name — this is what stops `analysis` from matching
  everything.
- **Plural folding.** `ETFs`/`etf` and `returns`/`return` match; a 6-character prefix lets
  `attribute` match an `attribution` keyword.

Body budget: 12,000 chars concatenated; skills are admitted best-first and later ones keep their slot
with `body_shed: true` and their tools still callable. Ordering is deterministic:
`(-score, -keyword_hits, -priority, id)` — at equal scores, the skill that matched more terms wins.

Optional frontmatter keys (all derivable, none required):

```yaml
keywords: [backtest, drawdown]
negative_keywords: [stock split]
stages: [discover, evaluate, decide, manage]
asset_classes: [stock, crypto, fx, option]
co_activate: [data-routing]
signal_sources: [cron, autopilot]
requires_env: [TUSHARE_TOKEN]
requires_toolsets: [browser]
platforms: [darwin, linux]
priority: 50
summary: one line that renders in the catalog
```

## 7. Agent API (`/v1`)

| Route | Shape |
|---|---|
| `POST /v1/backtest` | `{spec, background?, requestId?}` → `202 {id, status_url}` or `200 {result}` |
| `GET /v1/runs/{id}` | `{status: queued\|running\|done\|failed, result?, error?}` — accepts server id or client `requestId` |
| `POST /v1/check-plan` | proposed order → `{verdict: allow\|block, reason_code, checks[]}`; **pure, no model, no broker** |
| `GET /v1/quote?symbol=` | `{symbol, price, as_of, source, delayed_by_seconds}` |
| `GET /v1/journal?limit=` | rows without free-text notes |
| `GET /v1/benchmark` | projection over runs + journal + paper trades |
| `GET /v1/rules` | the risk rule list with ids and human text |

`background: true` together with `stream: true` is a 400. Status is resolvable by both ids. No model
calls on any `/v1` route.

## 8. Automations

```python
Trigger = (
  {"kind": "schedule", "every": int, "unit": "min|hour|day|week"}
  | {"kind": "calendar", "days": [0-6], "at": "HH:MM"}      # local time
  | {"kind": "once", "at": epoch_ms}
  | {"kind": "manual"}
  | {"kind": "price-cross", "symbol": str, "level": float, "dir": "above|below"}
  | {"kind": "price-hold", "symbol": str, "level": float, "dir": str, "for_ms": int}
  | {"kind": "wallet-event", "wallet": str, "event": str}
)
Step = (
  {"kind": "fetch-bars", "symbol": str, "timeframe": str}
  | {"kind": "check-condition", "rule": str}     # deterministic, never a model call
  | {"kind": "summarise", "prompt": str}          # model, optional
  | {"kind": "draft-plan", "setup": str}          # emits a plan; never fills
)
Delivery = {"channel": "in-app|telegram|discord|slack|feishu|email|...", "target": str|None}
Permission = "test" | "confirm-each" | "confirm-plan"      # no hands-off level
```

`check-condition` and `draft-plan` may not call a model or a broker; enforced by the executor's type
check, not by documentation.

## 9. Personalization modules

Each module is a named function returning text, with `enabled: bool` and a stable id:

`profile`, `learned_preferences`, `custom_instructions`, `tags`, `trading_summary`,
`linked_accounts`, `long_term_memory`, `trading_memory`, `behavior_memory`.

Rendered in that order; each is individually inspectable and disableable; disabling one must change the
prompt only inside that module's block (snapshot test).

## 10. Benchmark projection

```json
{
  "generated_at": 1765100000.0,
  "window": {"from": "2026-09-01", "to": "2026-12-07"},
  "basis": "paper",
  "rules_version": "risk-2026-12",
  "totals": {"decisions": 412, "allowed": 97, "refused": 315, "paper_pnl": -1.8, "max_drawdown_pct": 4.2},
  "by_rule": [{"rule": "max_risk_per_trade", "refusals": 120}],
  "rows": [{"ts": "...", "symbol": "...", "setup": "...", "verdict": "block", "reason_code": "...", "paper_pnl": null}]
}
```

Every number carries `basis: "paper"`, a window, and a `rules_version`. The page and the export say
"paper only, not investment advice" in the header and the footer.
