# 03 — Plan

Five phases. P0 is the only one that touches the runtime; the rest consume its precedence order. Each
phase ends with a test that fails if the behaviour is removed. No phase adds a dependency, a marketplace,
metering, custody, or a second source of truth for money.

Effort is focused days for one engineer who knows the repo.

---

## P0 — Distribution spine (7 days)

Two new modules and two small edits. After P0 a third party's skill pack can be installed from a git URL,
pinned to a commit, licence-checked, loaded by the existing router, and removed cleanly.

| Task | Files | Notes |
|---|---|---|
| 0.1 Install / validate / record | `agent/src/product/skillpack.py` (new) | `resolve_ref`, `stage`, `validate`, `commit`, `remove`, `read_manifest`. Git through `subprocess`; if `git` is absent, fail closed with `git_unavailable`. |
| 0.2 CLI verbs | `agent/cli/commands/skills.py` (new) | `list`, `show`, `add`, `install`, `upgrade`, `remove`. Grammar in [`contracts/cli.md`](contracts/cli.md). |
| 0.3 Register the command | `agent/cli/commands/parser.py` | Import `skills_parser`; one `skills_parser.register(subparsers)` call next to the other nine. |
| 0.4 Third root | `agent/src/product/resources/skills.py` | `EXTERNAL_SKILLS_DIR = USER_SKILLS_DIR.parent / "external"`; `SkillsLoader(..., external_skills_dir=None)`; `_load()` iterates `(user, external, bundled)` — the existing first-wins rule is unchanged, so precedence becomes `user > external > bundled`. |
| 0.5 Surface it | `agent/src/api/extensions_routes.py::_skills_snapshot()` | Replace the two-way `"user" if … else "bundled"` with a three-way source check, cheapest first: user, then external, then bundled. |
| 0.6 New frontmatter keys | `agent/src/skills/*/SKILL.md` (only where known) | `license`, `version`, `permission_tier`, `source_url`, `source_ref`. All optional; existing packs load unchanged. Contract: [`04-contracts.md`](04-contracts.md) §1. |
| 0.7 Licence gate | `agent/src/product/skillpack.py` | Allowlist: MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, MPL-2.0, 0BSD, CC0-1.0, Unlicense. Reads root `LICENSE*` / `COPYING`, `package.json` / `pyproject.toml` if present, then per-skill frontmatter. Anything else, or nothing recognisable → refuse, exit 2. `--force` does **not** bypass a licence refusal. |

**Explicitly not in P0:** no committed `skills/` mirror, no `pack.json`, no export, no UI.

**Acceptance**

1. `omega skill add <local-fixture-git-url> --ref v1 --id fixture` writes
   `~/.vibe-trading/skills/external/fixture/.omega-skill.json` with a 40-hex `source.commit`, and
   `SkillsLoader()` then returns the fixture's skills with `source == "external"`.
2. The same command against a fixture whose `LICENSE` is `Proprietary` exits **2**, writes nothing, and
   leaves no partial directory behind.
3. `--ref` given a branch name is resolved to a commit **before** any write; the manifest records both.
4. A pack skill whose frontmatter `name` collides with a bundled skill shadows it (external wins) and
   `omega skill list` reports the shadowing; `remove` restores the bundled skill with no restart.
5. `pytest agent/tests/test_skillpack.py agent/tests/test_omega_routing.py -q` is green, and
   `agent/src/product/skillpack.py` imports with stdlib only.
6. `python -c "from cli.main import main; main(['skill','list','--json'])"` still works with zero external
   packs installed (empty list, exit 0) — the feature is additive.

---

## P1 — Export to other agents (2 days)

| Task | Files | Notes |
|---|---|---|
| 1.1 Export command | `agent/cli/commands/skills.py` | `omega skill export --target claude-code\|codex\|openclaw\|hermes --out <dir> [--check]`. Copies `SKILL.md` + declared sidecar files; rewrites nothing inside the body. |
| 1.2 Per-target adapters | `agent/src/product/skillpack.py` | One table: target → destination layout. **Only the Claude Code layout (`<out>/.claude/skills/<name>/SKILL.md`) is confirmed today**; the other three are verified against each tool's docs during this task and pinned by a fixture test. |
| 1.3 Drift check | same | `--check` re-exports to a temp dir and diffs against `--out`; exit 5 on any difference. This is the CI hook a mirror repo would use later. |

**Acceptance:** export of the 91 builtins produces 91 directories under the target root and `--check`
returns 0 on a second run, 5 after one file is edited. No file outside `--out` is touched.

---

## P2 — Legibility (2 days)

| Task | Files | Notes |
|---|---|---|
| 2.1 External in the API and UI | `agent/src/api/extensions_routes.py`, the extensions panel | The snapshot already carries `source`; the UI must render a third badge and not assume two. |
| 2.2 `skill doctor` | `agent/cli/commands/skills.py` | Reports: packs found per source, shadowed names, manifests whose `source.commit` no longer matches the installed tree, packs with no licence, packs whose declared `source_ref` cannot be resolved. |
| 2.3 `doctor --routing-eval` | reuses `agent/src/product/routing_eval.py` | Runs the 40-case eval over the **current** catalog (builtins + external + user). A pack that displaces a builtin skill shows up as a hit@5 drop. No model calls. |

**Acceptance:** `doctor` exits 0 on a clean install, 2 when a manifest hash mismatches, and
`--routing-eval` prints hit@5 with the external pack installed. A pack that shadows a top-5 skill for a
seeded case is reported.

---

## P3 — Authoring (1.5 days)

| Task | Files | Notes |
|---|---|---|
| 3.1 `skill new` | `agent/cli/commands/skills.py` | Emits `USER_SKILLS_DIR/<slug>/SKILL.md` with `name`, `description`, `category`, `version`, `license`, `permission_tier: READ_ONLY` prefilled. Refuses to overwrite without `--force`. |
| 3.2 Writer emits the new keys | `agent/src/tools/skill_writer_tool.py` | `save_skill` gains the same keys so model-authored skills are exportable and licence-labelled (`license` defaults to the repo's licence, not to a third party's). |

**Acceptance:** `skill new foo` then `skill export --target claude-code` yields a directory that passes
`--check`; a `save_skill` call produces frontmatter the loader parses with no warnings.

---

## P4 — Optional mirror (1–2 days, only if a second publisher appears)

| Task | Notes |
|---|---|
| 4.1 Separate `omega-skills` repo | `skills/<name>/SKILL.md` + `pack.json`. Not created now: P0 already makes this repo installable by URL, so a mirror duplicates 91 directories and needs a drift gate to stay honest. |
| 4.2 CI `export --check` | Reuses 1.3. Fails the mirror build when it drifts from `agent/src/skills`. |

**Acceptance:** the mirror's CI is red when one skill body differs by a byte.

---

## Definition of done (every phase)

- The new behaviour has a test that fails when the behaviour is removed.
- `pytest agent/tests/test_skillpack.py agent/tests/test_omega_routing.py agent/tests/test_omega_router_wiring.py -q` is green.
- No new runtime dependency; `skillpack.py` imports only the stdlib.
- No change to the flat-catalog character budget when zero packs are installed.
- No custody, no broker write path, no new balance.

## Sequencing notes

- 0.4 before 0.6: the third root must exist before any pack can declare a licence there.
- 0.7 before 0.2 ships to a user: the gate has to be in the install path, not in a review step.
- 1.2's four target layouts are the only genuinely uncertain part of this plan; if a target's documented
  layout disagrees with the table, the table changes and the interface does not.
- P2.3 depends on P1.0 existing only for `--out`; `doctor` itself is independent of export.
- Nothing in P0–P3 changes `agent/src/product/routing.py`. If a task appears to need a router change, the
  design is wrong.
