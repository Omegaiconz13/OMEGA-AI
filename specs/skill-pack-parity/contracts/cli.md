# Contract — `omega skill` CLI

Implemented in `agent/cli/commands/skills.py`, registered by one call in
`agent/cli/commands/parser.py::build_parser()`. There is no `console_scripts` entry; the command is reached
through `agent/cli/main.py::main(argv)` like every other subcommand.

---

## Grammar

```
omega skill list   [--source all|bundled|external|user] [--json]
omega skill show   <name> [--json]
omega skill add    <git-url> [--ref <ref>] [--id <slug>] [--subpath <path>]
                             [--note <text>] [--force] [--dry-run] [--json]
omega skill install <owner>/<repo>[@<skill>] [--ref <ref>] [--id <slug>]
                             [--note <text>] [--force] [--dry-run] [--json]
omega skill upgrade <id> [--ref <ref>] [--force] [--json]
omega skill remove  <id> [--force] [--json]
omega skill doctor  [--routing-eval] [--json]
omega skill export  --target <claude-code|codex|openclaw|hermes> --out <dir> [--check] [--json]
omega skill new     <slug> [--category <category>] [--dir <path>] [--force] [--json]
```

`install` is sugar: `<owner>/<repo>[@<skill>]` becomes `url = https://github.com/<owner>/<repo>.git`,
`id = <repo>` (slugified), and `@<skill>` becomes a `skill_filter`. Any other argument is an error, not a
silent URL guess.

## Flags

| Flag | Applies to | Behaviour |
|---|---|---|
| `--source` | `list` | Default `all`. Filters by the resolved source of each row. |
| `--ref` | `add`, `install`, `upgrade` | Branch, tag or sha. Resolved to a 40-hex commit **before any write**. Default `HEAD`. On `upgrade`, omitting it re-resolves the ref recorded in the manifest. |
| `--id` | `add`, `install` | Installs under this directory name. Defaults to the repo basename, slugified. |
| `--subpath` | `add`, `install` | Path inside the clone that holds the skills. Used for `agent/src/skills` when installing this repo. |
| `--note` | `add`, `install` | Recorded in the manifest, ≤ 500 chars. |
| `--force` | `add`, `install`, `upgrade`, `remove`, `new` | Replaces an existing target / overrides a shadowing warning. **Never overrides a licence refusal.** |
| `--dry-run` | `add`, `install` | Resolves, clones to a temp dir, validates, prints the manifest it *would* write, exits 0. Writes nothing to `external/`. |
| `--check` | `export` | Exports to a temp dir and diffs against `--out`; no mutation of `--out`. |
| `--routing-eval` | `doctor` | Runs `agent/src/product/routing_eval.py` over the current catalog and prints hit@5. |
| `--json` | all | Machine output. One object on stdout, nothing else. |

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Success, including a no-op upgrade (same commit) and `--dry-run`. |
| `1` | Usage error: unknown verb, missing argument, bad `--id` slug, `--subpath` escaping the clone, target already installed without `--force`. |
| `2` | Refused by policy: licence not in the allowlist, licence unrecognisable, pack too large, symlink escape, no `SKILL.md` found. |
| `3` | Not found: unknown `<name>` for `show`, unknown `<id>` for `upgrade` / `remove`. |
| `4` | Environment or network: `git` absent, clone failed, ref does not resolve. |
| `5` | Drift: `export --check` found a difference. |

Codes are distinct so a script can retry `4` and must not retry `2`.

## `--json` envelope

Every command, success or failure, emits exactly one object:

```json
{
  "ok": true,
  "command": "skill.add",
  "data": {},
  "warnings": [],
  "error": null
}
```

```json
{
  "ok": false,
  "command": "skill.add",
  "data": null,
  "warnings": [],
  "error": { "code": "license_refused", "message": "GPL-3.0 is not in the allowlist" }
}
```

Rules:

- `command` is `skill.<verb>`, not the raw argv.
- `data` per verb:

| Verb | `data` |
|---|---|
| `list` | `{skills: [{name, description, category, source}], shadowed: [{name, shadowed_by}], counts: {bundled, external, user}}` |
| `show` | `{name, description, category, source, path, frontmatter: {…}}` |
| `add` / `install` | `{id, installed: bool, commit, license, skills: [name], manifest_path, dry_run: bool}` |
| `upgrade` | `{id, from_commit, to_commit, changed: bool}` |
| `remove` | `{id, removed: bool}` |
| `doctor` | `{packs: [{id, ok, issues: [{code, detail}]}], routing_eval: {hit_at_5, cases} \| null}` |
| `export` | `{target, out, written: int, changed: int, check: bool}` |
| `new` | `{name, path, created: bool}` |

- `warnings` is an array of `{code, message}` and never fails a command.
- `error.code` uses the snake_case codes from [`../data-model.md`](../data-model.md) validation table plus
  `usage_error`, `not_found`, `git_unavailable`, `clone_failed`, `ref_not_found`, `drift`.
- Without `--json`, human output may be anything readable; the exit code is still the contract.

## Behaviour that is part of the contract

1. `list` with zero external packs exits `0` and prints the 91 builtins — the command is additive.
2. `add` against a pack whose licence is `Proprietary` exits `2` and leaves `external/` unchanged
   (no directory, no temp dir after the `finally`).
3. `add --dry-run` performs every read and validation but no write, and its printed manifest is byte-equal
   to the one a real run writes.
4. `upgrade` with an unchanged resolved commit exits `0` with `changed: false` and touches nothing.
5. `remove` restores any shadowed bundled skill immediately; no restart, because the loader re-reads on the
   next `SkillsLoader()` construction.
6. `export --check` exits `5` and lists the differing files; it never writes to `--out`.
