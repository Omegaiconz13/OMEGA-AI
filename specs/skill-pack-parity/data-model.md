# Data model — Phase 1

Entities for the skill supply chain. The runtime entity `Skill` already exists and is reused unchanged; the
new entities describe *installations*, not skills.

---

## `SkillSource` (enum)

| Value | Root | Writable by |
|---|---|---|
| `user` | `~/.vibe-trading/skills/user` | `skill_writer_tool`, `omega skill new` |
| `external` | `~/.vibe-trading/skills/external/<id>` | `omega skill add` / `upgrade` / `remove` |
| `bundled` | `agent/src/skills` | nobody at runtime |

Rendered in `_skills_snapshot()` and in `omega skill list`. Replaces today's two-way `"user" if … else
"bundled"` expression.

---

## `SkillInstall`

One record per installed pack. Serialised as `.omega-skill.json`.

| Field | Type | Validation |
|---|---|---|
| `schema_version` | int | must be `1` |
| `id` | string | `^[a-z0-9][a-z0-9-]{0,63}$`; unique among external packs |
| `source.url` | string | non-empty; passed to git as one argv element |
| `source.subpath` | string \| null | relative; no `..`, not absolute; must resolve inside the clone |
| `source.ref` | string | as requested (`main`, `v1.2.0`, or a sha) |
| `source.commit` | string | **40 lowercase hex**; resolved before any write |
| `license` | string | must be in the allowlist at install time; recorded verbatim |
| `license_source` | enum | `manifest` \| `license_file` \| `frontmatter` \| `none` |
| `installed_at` | string | ISO-8601 UTC |
| `omega_version` | string \| null | version of the tool that installed it |
| `files` | array | `{path, sha256}` per regular file; `path` relative, forward slashes |
| `skills` | array | `{name, path}` for each `SKILL.md` found |
| `note` | string \| null | free text from `--note`, ≤ 500 chars |

Uniqueness: `id` is unique in `~/.vibe-trading/skills/external/`. A skill `name` is **not** unique across
sources — see `04-contracts.md` §5.

Relationships: `SkillInstall 1 — N files`, `SkillInstall 1 — N skills`, `Skill{name} — 0..1 SkillInstall`
(via `skills[].name`).

---

## `LicenseDecision`

| Field | Type | Meaning |
|---|---|---|
| `decision` | enum | `allowed` \| `refused` \| `unknown` |
| `license` | string \| null | normalised identifier, when one was recognised |
| `source` | enum | where it was read from |
| `reason` | string | short machine code, e.g. `not_in_allowlist`, `no_license_found` |

`refused` and `unknown` are both non-installable. They differ only in message: `refused` names the licence,
`unknown` says nothing recognisable was found.

---

## `InstallPlan` (transient, never serialised)

Produced by parsing the CLI arguments, consumed by the installer. Writing it down as a type is what makes
`add` and `install` the same code path.

| Field | Derived from |
|---|---|
| `url` | positional, or `https://github.com/<owner>/<repo>.git` |
| `ref` | `--ref`, default `HEAD` |
| `id` | `--id`, or the repo basename, slugified |
| `subpath` | `--subpath`, optional |
| `skill_filter` | `@<skill>` in the `install` shorthand, optional |
| `note` | `--note` |
| `force` | `--force` |
| `dry_run` | `--dry-run` |

---

## `ExportTarget` (enum)

`claude-code` | `codex` | `openclaw` | `hermes`.

Each maps to a destination layout function. Only `claude-code` is confirmed at plan time
(`<out>/.claude/skills/<name>/SKILL.md`); the other three are verified in P1.2 and pinned by a fixture test.
An unknown target is a usage error (exit 1), not a fallback.

---

## Install state machine

```
        ┌──────────┐
        │  absent  │
        └────┬─────┘
             │ add / install
             ▼
        ┌──────────┐   git failure, bad ref, bad subpath,
        │ staging  │──▶ oversize, symlink escape ──────────┐
        └────┬─────┘                                      │
             │ files placed in a temp dir                 │
             ▼                                             │
        ┌──────────┐   licence not in allowlist            │
        │validating│───────────────────────────────────────┤
        └────┬─────┘                                      │
             │ manifest built, hashes computed            │
             ▼                                             │
        ┌──────────┐   rename into place fails            │
        │committing│───────────────────────────────────────┤
        └────┬─────┘                                      │
             │ manifest written last                     │
             ▼                                             ▼
        ┌──────────┐                                  ┌─────────┐
        │installed │◀──── upgrade (re-stage) ─────────│ rolled  │
        └────┬─────┘                                  │  back   │
             │ remove                                 └─────────┘
             ▼                                          (nothing
        ┌──────────┐                                    written,
        │  absent  │                                    dir removed)
        └──────────┘
```

Rules:

- **No in-place mutation.** Every install and upgrade stages into a fresh temp directory and renames. There
  is no partial-update state other than `incomplete_install`.
- **`rolled back` is observable, not silent.** The command exits non-zero with the reason; the temp dir is
  removed in a `finally`.
- **`incomplete_install`** is the name `doctor` gives to a directory under `external/` with no readable
  `.omega-skill.json`. The loader skips it, so a half-copied pack never serves skills.
- **`upgrade` is `remove + add` under one lock**, with the old directory kept until the new one validates,
  so a failed upgrade leaves the previous version installed.
- **`remove`** deletes the pack directory. It cannot fail into a half state that affects another pack.

---

## Validation rules (install)

| Rule | Failure code | Exit |
|---|---|---|
| `id` matches the slug pattern | `invalid_id` | 1 |
| `--subpath` relative, no `..`, resolves inside the clone | `invalid_subpath` | 1 |
| `git` present on PATH | `git_unavailable` | 4 |
| Ref resolves to a commit | `ref_not_found` | 4 |
| Clone succeeds (depth 1 at the resolved commit) | `clone_failed` | 4 |
| ≤ 5,000 files, ≤ 50 MiB, each `SKILL.md` ≤ 256 KiB | `pack_too_large` | 2 |
| No symlink resolving outside the staging dir | `symlink_escape` | 2 |
| At least one `SKILL.md` found under `subpath` | `no_skills_found` | 2 |
| Licence in allowlist | `license_refused` / `license_unknown` | 2 |
| Existing `id` replaced only with `--force` | `already_installed` | 1 |

Exit codes are the shared table in [`contracts/cli.md`](contracts/cli.md).
