# 01 — Where Omega stands

Measured on 2026-12-08 by reading the files named below, not from memory. Numbers are counts and
behaviours that can be re-derived with the command next to them.

## 1. The runtime is real

| Piece | Path | What it actually does |
|---|---|---|
| Corpus | `agent/src/skills/*/SKILL.md` | `ls -d agent/src/skills/*/ \| wc -l` → **91**. Each directory is one pack with a `SKILL.md`. |
| Loader | `agent/src/product/resources/skills.py` | `Skill` dataclass: `name, description, category, body, dir_path, metadata`. `SkillsLoader(skills_dir=None, user_skills_dir=None)`; `self.skills_dir = skills_dir or Path(__file__).resolve().parents[2] / "skills"`. `_load()` iterates `(user, bundled)` with a `seen_names` set, so the **first** occurrence of a frontmatter `name` wins. |
| User root | same file | Module-level `USER_SKILLS_DIR = Path.home() / ".vibe-trading" / "skills" / "user"`. |
| Catalog | same file | `get_descriptions()` renders categories in a fixed order (`data-source, strategy, analysis, asset-class, crypto, flow, tool, other`). This is the 20,616-character block. |
| Content | same file | `get_content()` re-reads the file from disk when asked mid-session, so an edited skill is picked up without a restart. `split_sections()` / `find_sections()` support partial loads. |
| Frontmatter | `agent/src/product/resources/frontmatter.py` | Hand-rolled, no PyYAML. Scalars, single-line bracketed lists, booleans. |
| Router | `agent/src/product/routing.py` | Deterministic scoring with reasons, negative keywords, conditions, co-activation and a body budget. |
| Router wiring | `agent/src/product/context.py::_skill_block` | Replaces the flat `get_descriptions()` call when `VT_SKILL_ROUTER=1`; falls back to the flat list on any exception or empty message. |
| Router eval | `agent/src/product/routing_eval.py`, `agent/evals/router_cases.json` | 40 fixed cases, **hit@5 = 1.00**, no model calls. |
| Authoring | `agent/src/tools/skill_writer_tool.py` | `save_skill` / `patch_skill` write to `USER_SKILLS_DIR/<slug>`; the body is a string the model produces. |
| Surfacing | `agent/src/api/extensions_routes.py::_skills_snapshot()` | Iterates `SkillsLoader().skills`, computes `source = "user" if directory and USER_SKILLS_DIR in directory.parents else "bundled"`, returns `{name, description, category, source}` sorted by `(category, name)`. |
| CLI plumbing | `agent/cli/commands/parser.py::build_parser()`, `agent/cli/main.py::main(argv)` | `build_parser()` imports nine `*_parser` modules and calls each `.register(subparsers)`. There is no `[project.scripts]` / `console_scripts` entry anywhere, so the CLI is a Python entry function, not an installed binary. |

So the load → score → render → author → surface loop is complete **for skills that already sit in the
repo or in `~/.vibe-trading/skills/user`**.

## 2. The supply chain is absent

Four gaps, each stated as "what Omega has" vs "what Minara has".

### Gap 1 — nothing can install a skill from outside the repo

Omega: a skill exists because a developer added `agent/src/skills/<name>/SKILL.md`, or because the model
called `save_skill`. There is no import path for a third party's pack.

Minara: `minara skills add <git-url> [--ref --id --subpath --note --force]`, plus
`minara skills install <owner/repo>[@skill]` as the shorthand.

### Gap 2 — no install record and no licence gate

Omega: `grep -E '^(license|version|permission_tier):' -r agent/src/skills` → **0 matches**. Nothing
records which commit a pack came from, which skills it contributed, or what its licence is. Nothing
refuses a pack whose licence forbids redistribution.

Minara: a per-install `.minara-skill.json`, licence detection, and a **refusal** of proprietary licences
at install time.

### Gap 3 — no external source tier

Omega: two roots, `user` then `bundled`. A third-party install has nowhere to live. Putting it in
`agent/src/skills/` means writing into the installed package — it is lost or conflicted on upgrade, and
it is wrong for a read-only install. Putting it in `USER_SKILLS_DIR` erases the distinction between "a
skill I wrote" and "a pack someone else published", which is exactly the distinction the licence gate and
`skill remove` need.

Minara: a third root, `apps/agent/src/skills/external/<id>/`, vendored into the app tree and built at boot
by `buildExternalDomainSkills()` through the same registry as builtins.

### Gap 4 — no export, and no authoring scaffold

Omega: `skill_writer_tool` produces a body in `USER_SKILLS_DIR`. There is no command that emits a portable
skill directory, and no `omega skill new` to start one. A skill written here cannot be used in Claude Code,
Codex, OpenClaw or Hermes without hand-copying files.

Minara: their pack is a plain `skills/<name>/SKILL.md` tree that those agents read directly, which is why
"works in Claude Code / Codex / Hermes / OpenClaw" is a real claim rather than a slogan.

## 3. The one deliberate divergence

Minara vendors external packs **into the application source tree**. Omega installs them into **user
space**: `~/.vibe-trading/skills/external/<id>/`.

Reason: `agent/src/skills` ships inside the installed package. Writing there breaks on a read-only
install, collides with `git pull`, and makes `upgrade` / `remove` a source-control operation. User space
keeps installs out of the product's own version control, which is the same choice `USER_SKILLS_DIR`
already made for authored skills.

Consequence to accept: an external pack is per-user, not per-checkout. A CI job that needs a third-party
pack must install it explicitly — which is what `quickstart.md` does.

## 4. What this means for the plan

- The loader change is **one loop**: a third root between `user` and `bundled` in precedence, i.e.
  iteration order `(user, external, bundled)` with the existing first-wins rule untouched.
- The surfacing change is **one expression**: `_skills_snapshot()` must be able to say `"external"`.
- Everything else is new code that does not touch the runtime: `skillpack.py` (install / validate /
  record), `skills.py` CLI (verbs), and the export adapters.
- The router needs **no change**. Installed skills become `Skill` objects like any other, so they are
  scored, budgeted and gated by the code that already exists.
