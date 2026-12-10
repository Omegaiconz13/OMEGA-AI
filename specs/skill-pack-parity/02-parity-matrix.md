# 02 — Parity matrix

Decision verbs: **build** (new code), **wire** (existing code, new caller), **adopt-wording** (the concept
already holds; document it and change nothing), **skip** (deliberately not copied). Effort in focused days
for one engineer who knows the repo.

## Distribution

| # | Minara capability | Omega today | Decision | Phase | Effort |
|---|---|---|---|---|---|
| 1 | A public, MIT-licensed skill pack repo | Skills are in-tree only; no distributable artifact | **adopt-wording** — the pack *is* this repo, installed by git URL with `--subpath agent/src/skills`. No mirror, no duplicate tree. | P0 | 0 |
| 2 | `skills add <git-url> [--ref --id --subpath --note --force]` | Nothing | **build** — `agent/src/product/skillpack.py` + `omega skill add` | P0 | 2 |
| 3 | `skills install <owner/repo>[@skill]` shorthand | Nothing | **build** — parses to the same install plan as #2 | P0 | 0.5 |
| 4 | `.minara-skill.json` per-install manifest | Nothing | **build** — `.omega-skill.json` beside the pack, commit-pinned | P0 | 0.5 |
| 5 | Licence detection, refusal of proprietary packs | 0 licence declarations in 91 packs | **build** — allowlist gate, fail closed on unknown | P0 | 1 |
| 6 | External skills through the same registry/router ("no separate code path") | Two roots only; router takes any `Skill` | **wire** — third root in `SkillsLoader._load()` + `"external"` in `_skills_snapshot()` | P0 | 1 |
| 7 | `skills list` / `skills search` over installed packs | `_skills_snapshot()` lists, but with two sources and no CLI command | **wire** — `omega skill list` reads the same loader; `search` filters name + description | P0 | 0.5 |
| 8 | `skills upgrade <id>` / `skills remove <id>` | Nothing | **build** — re-resolve ref, re-stage, swap; remove deletes the pack dir only | P0 | 1 |

## Portability

| # | Minara capability | Omega today | Decision | Phase | Effort |
|---|---|---|---|---|---|
| 9 | Skills usable in Claude Code / Codex / Hermes / OpenClaw | Pack format is already `SKILL.md`, but there is no export | **build** — `omega skill export --target <t>`, file copy only, no live sync | P1 | 2 |
| 10 | `skills new` authoring scaffold | `save_skill` writes a body; no scaffold, no portable output | **build** — `omega skill new` emits a valid frontmatter block; `skill_writer_tool` gains the new keys | P3 | 1.5 |
| 11 | Skill benchmark (`crypto-skill-benchmark`) | `routing_eval.py` already scores hit@5 with no model calls | **wire** — fold into `omega skill doctor --routing-eval` instead of new bench infrastructure | P2 | 1 |

## Metadata and gating

| # | Minara capability | Omega today | Decision | Phase | Effort |
|---|---|---|---|---|---|
| 12 | Per-tool permission tier declared on a skill | Tiers frozen in `04-contracts.md` of `omega-parity`; skills declare nothing | **adopt-wording** — `permission_tier` on a skill is **advisory metadata only**. The tool-level gate stays the sole enforcement point, so a third-party pack cannot elevate itself. | P0 | 0 |
| 13 | A curated, discoverable catalogue of third-party skills | Nothing | **skip** in this plan; `omega skill list --source external` is the whole catalogue until there is more than one publisher | — | — |

## Refused

| # | Minara capability | Decision | Why |
|---|---|---|---|
| 14 | Paid skill marketplace | **skip** | Requires custody of funds and a billing relationship; contradicts the local-first, user-authorizes-everything contract. |
| 15 | Credit metering / usage billing | **skip** | Same. Usage telemetry exists for the audit log, not for invoicing. |
| 16 | Wallet, custody, fiat on-ramp, x402 agent payments | **skip** | Money movement stays in the broker adapters behind the existing fail-closed order guard. No new balance, no second source of truth. |
| 17 | Mobile apps | **skip** | Out of scope for a skills plan. |
| 18 | Vendoring external packs into the application source tree | **skip** | Deliberate divergence: installs go to `~/.vibe-trading/skills/external/<id>/`. See `01-where-omega-stands.md` §3. |

## Reading the matrix

- **P0 is 7 of the 9 build/wire rows**, because distribution without the licence gate and the install
  record is a supply-chain hole rather than a feature.
- **Nothing here touches the model loop.** The one runtime edit is `SkillsLoader._load()` plus one
  expression in `_skills_snapshot()`.
- **Rows 14–17 are the boundary of the product, not a backlog.** They are listed so a later reader does
  not mistake their absence for an oversight.
