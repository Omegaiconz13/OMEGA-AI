# 04 — Contracts

The interfaces P0–P3 must honour. Anything here that changes is a breaking change and needs a schema
version bump plus a note in the changelog.

---

## 1. Skill frontmatter keys

Existing keys stay exactly as they are (`name`, `description`, `category`, and whatever a pack already
uses). Five optional keys are added. All five are **flat scalars** because
`agent/src/product/resources/frontmatter.py` is hand-rolled and supports only plain/quoted strings,
single-line bracketed lists and booleans.

| Key | Type | Required | Meaning | Absent means |
|---|---|---|---|---|
| `license` | string | no | SPDX identifier for this skill | inherit the pack's manifest licence; if neither exists, `unknown` |
| `version` | string | no | Skill revision, free-form (`1`, `1.2.0`) | `0` |
| `permission_tier` | string | no | Advisory tier name, one of the four frozen names | `ALWAYS_CONFIRM` for display purposes |
| `source_url` | string | no | Origin of a non-authored skill | absent |
| `source_ref` | string | no | Commit or tag the skill came from | absent |

Rules:

1. **`permission_tier` is metadata, never enforcement.** A skill file cannot elevate or lower what a tool
   is allowed to do. The tool-level gate in `agent/src/product/tool_policy.py` (specced in
   `../omega-parity/04-contracts.md` §1–2) remains the only thing that decides. An unknown value is
   rendered as `ALWAYS_CONFIRM` and produces a `doctor` warning; it is **not** an install failure.
2. **No nested maps, no multi-line values.** A pack needing structured data puts it in a sidecar file
   listed in the manifest's `files`, not in frontmatter.
3. A key the parser cannot read is a warning, not a crash: the skill loads with that key ignored. The
   loader's fail-closed behaviour is reserved for the *licence gate*, not for optional display metadata.

## 2. `.omega-skill.json` — the install record

One file per installed pack, at `~/.vibe-trading/skills/external/<id>/.omega-skill.json`. Authoritative
for `upgrade`, `remove` and `doctor`. Full schema and example in
[`contracts/manifests.md`](contracts/manifests.md).

Non-negotiable fields: `schema_version`, `id`, `source.url`, `source.commit` (40-hex), `source.ref`,
`license`, `installed_at`, `files[]` with a `sha256` each.

Rules:

- `source.commit` is resolved **before** the first write. A branch or tag in `--ref` is recorded in
  `source.ref` as given and in `source.commit` as the resolved object id.
- `files[]` is the integrity baseline: `doctor` reports a pack whose tree no longer matches.
- The manifest is written **last**, by rename of a temp file, so a crash mid-install leaves a directory
  with no manifest — which the loader skips and `doctor` reports as `incomplete_install`.

## 3. `pack.json` — a distributable pack's own descriptor (deferred to P4)

Only needed if a standalone mirror repo exists. Shape is specified in
[`contracts/manifests.md`](contracts/manifests.md) §2 so P4 does not have to re-litigate it. P0–P3 never
read or write it.

## 4. `omega skill` CLI

Grammar, flags, exit codes and the `--json` envelope are frozen in [`contracts/cli.md`](contracts/cli.md).

Two rules that belong here because they are policy, not syntax:

1. **A licence refusal exits 2 and `--force` does not override it.** `--force` exists for "replace the
   directory that is already there" and "install despite a shadowing warning". It never turns a
   non-allowlisted licence into an accepted one.
2. **`remove` is a directory delete plus a manifest delete, and nothing else.** It never touches
   `agent/src/skills`, never touches `USER_SKILLS_DIR`, and never edits another pack's manifest.

## 5. Loader precedence and collisions

```
user  (~/.vibe-trading/skills/user)        highest
external (~/.vibe-trading/skills/external) middle
bundled (agent/src/skills)                 lowest
```

`SkillsLoader._load()` iterates `(user, external, bundled)` and keeps the first occurrence of a frontmatter
`name`, exactly as it keeps the first of `(user, bundled)` today.

Collision semantics:

| Situation | Behaviour |
|---|---|
| External skill shadows a bundled skill | External wins. Not an error. `list` shows one row with `source: external` and `shadowed_by: null`; the shadowed bundled name appears in `list --json` under `shadowed[]`. |
| Two external packs declare the same name | Both load; the later `id` in sorted order wins deterministically. `doctor` reports `duplicate_external_name`. |
| User skill shadows an external one | User wins, silently — that is the documented escape hatch for "I want my version". |
| Same name, same source root | Parser-level duplicate; first by path order wins, `doctor` reports it. |

No install and no removal may change the set of names returned by the loader for a *different* source
root beyond the shadowing rules above. In particular, installing a pack must not be able to remove a
bundled skill from the catalog; it can only shadow it while installed.

## 6. Tier vocabulary

Reuse the four names frozen in `../omega-parity/04-contracts.md` §1 unchanged:

`READ_ONLY` (1), `CONFIRM_ONCE` (2), `ALWAYS_CONFIRM` (3), `MANUAL_ONLY` (4).

Do not introduce a fifth tier, a per-skill numeric scale, or a per-pack policy file. An unknown
`permission_tier` string is not a new tier; it is unknown metadata rendered as `ALWAYS_CONFIRM` with a
`doctor` warning.

## 7. Export contract

`omega skill export --target <t> --out <dir> [--check]`:

- Reads the current catalog through `SkillsLoader`, not the filesystem directly, so export and routing can
  never disagree about which version of a shadowed skill is live.
- Writes only under `<dir>`. Creates directories; never deletes anything it did not create in the same run.
- `--check` writes to a temp dir, diffs, and exits 5 on difference. It never mutates `<dir>`.
- The exported `SKILL.md` body is byte-identical to the source. Frontmatter may be re-emitted in canonical
  key order; that is the only permitted transformation, and `--check` compares the canonicalised form.
