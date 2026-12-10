# Omega AI — skill-pack parity plan (Minara-shaped, Omega-owned)

Status: **plan only, nothing implemented**. Written 2026-12-08 against Omega AI on `main`.

Comparison source: Minara's public skill pack and agent —
[`github.com/Minara-AI/skills`](https://github.com/Minara-AI/skills) (MIT, top-level `skills/minara/`,
`scripts/`, CI), `Minara-AI/minara-skills`, `Minara-AI/minara-cli`, `Minara-AI/Documentation`, plus
`https://minara.ai/docs/trade/minara-skills`, `https://agent.minara.ai/docs/system-design/skills-system`
and `https://agent.minara.ai/docs/reference/cli/subcommands`.

## The thesis in one paragraph

Omega already has the skills **runtime**: 91 packs, a two-root loader with user override, a deterministic
router that scores 1.00 hit@5 on 40 cases, a skill-writer tool, and a measured context win of
**20,616 → 3,871 characters** when routing replaces the flat catalog. What it does not have is the skills
**supply chain**. There is no way to install a skill pack from a git URL, pin it to a commit, record what
was installed and under which licence, refuse a pack that is not openly licensed, or hand the same pack to
another agent (Claude Code, Codex, OpenClaw, Hermes). Minara's edge here is not model quality or tool
count — it is that their skills are a *distributable artifact* with a manifest and a licence gate, loaded
through the same registry as builtins ("no separate code path"). This plan buys exactly that layer and
refuses their marketplace, metering, custody and fiat on-ramp.

## Files

| File | What it decides |
|---|---|
| [`01-where-omega-stands.md`](01-where-omega-stands.md) | Measured inventory of the skill runtime, with paths, and the four supply-chain gaps. |
| [`02-parity-matrix.md`](02-parity-matrix.md) | Minara capability → Omega today → decision (build / wire / adopt-wording / skip) → phase. |
| [`03-plan.md`](03-plan.md) | Phased delivery: tasks, files touched, acceptance tests, effort, sequencing. |
| [`04-contracts.md`](04-contracts.md) | The interfaces to freeze: frontmatter keys, install manifest, `pack.json`, CLI grammar, loader precedence, tier metadata. |
| [`05-risks-and-non-goals.md`](05-risks-and-non-goals.md) | What not to copy, and the failure mode each guard prevents. |
| [`research.md`](research.md) | The eleven open questions, each resolved with Decision / Rationale / Alternatives. |
| [`data-model.md`](data-model.md) | Entities, validation rules and install state machine. |
| [`contracts/cli.md`](contracts/cli.md) | The `omega skill` command surface, exit codes, JSON envelope. |
| [`contracts/manifests.md`](contracts/manifests.md) | `.omega-skill.json` and `pack.json` schemas. |
| [`quickstart.md`](quickstart.md) | Runnable end-to-end validation against a local git fixture. |

`README` … `05` follow the [`specs/omega-parity/`](../omega-parity/) series. `research`, `data-model`,
`contracts/` and `quickstart` are the plan-workflow artifacts; they exist because this plan was produced
through the plan workflow, not because the series is missing anything.

## What already exists

| Surface | Where | Behaviour |
|---|---|---|
| Pack corpus | `agent/src/skills/*/SKILL.md` | Exactly **91** packs, in-tree, shipped inside the package. |
| Loader | `agent/src/product/resources/skills.py` | `Skill(name, description, category, body, dir_path, metadata)`; `SkillsLoader` walks `(user, bundled)` and keeps the **first** name seen, so user overrides bundled. `USER_SKILLS_DIR = ~/.vibe-trading/skills/user`. |
| Frontmatter | `agent/src/product/resources/frontmatter.py` | Hand-rolled parser: plain/quoted scalars, single-line bracketed lists, booleans. No nested maps. |
| Router | `agent/src/product/routing.py`, `agent/src/product/context.py::_skill_block` | Deterministic L0 catalog, wired behind `VT_SKILL_ROUTER=1`, flat catalog on any error. |
| Router eval | `agent/src/product/routing_eval.py`, `agent/evals/router_cases.json` | 40 cases, **hit@5 = 1.00**. No model calls. |
| Authoring | `agent/src/tools/skill_writer_tool.py` | `save_skill` / `patch_skill` write a body into `USER_SKILLS_DIR/<slug>`. |
| Surfacing | `agent/src/api/extensions_routes.py::_skills_snapshot()` | Returns `{name, description, category, source}` with `source` hardcoded to `"user"` or `"bundled"`; `extensions_snapshot()` also reports `skills_directory`. |
| CLI | `agent/cli/main.py::main(argv)`, `agent/cli/commands/parser.py::build_parser()` | Every command is a `*_parser` module with `.register(subparsers)`. No `console_scripts` / `[project.scripts]` anywhere in the repo. |

## The numbers that motivate the plan

- **91** skill packs, and **0** of them carry `license:`, `version:` or `permission_tier:` frontmatter
  (grep over `agent/src/skills`: zero matches). There is nothing for a licence gate to read today.
- A flat catalog costs **20,616 characters per turn**; routed, the measured turn is **3,871** (5.3×).
  Distribution adds skills, so it must not add to that number — installed packs enter the same router.
- Precedence today is two levels (`user > bundled`). A third-party install has no root that survives a
  `git pull`, which is why installs go to user space, not the package tree.

## Scope rule

One module of new runtime code (`agent/src/product/skillpack.py`) and one CLI module
(`agent/cli/commands/skills.py`). No new runtime dependency: git is called through `subprocess` and the
feature fails closed if `git` is absent. No committed mirror of the 91 packs. No marketplace, no metering,
no custody, no on-ramp.

## Sequencing rule

Distribution before authoring, and the licence gate before the first install. P0 is the only phase that
touches the loader; everything after it consumes the resulting precedence order. Every phase ends with a
test that fails if the behaviour is removed.
