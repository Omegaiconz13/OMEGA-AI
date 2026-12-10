# Contract — manifests

Two files. `.omega-skill.json` is written by P0 and is authoritative. `pack.json` is deferred to P4 and is
specified here so P4 does not re-litigate it.

---

## 1. `.omega-skill.json` — one per installed pack

Location: `~/.vibe-trading/skills/external/<id>/.omega-skill.json`.

```json
{
  "schema_version": 1,
  "id": "omega-skills",
  "source": {
    "url": "https://github.com/omega-ai/OMEGA-AI.git",
    "subpath": "agent/src/skills",
    "ref": "v1.4.0",
    "commit": "0c200d11a4b1c9f2e7d3a8b6c5f4e3d2c1b0a9f8"
  },
  "license": "MIT",
  "license_source": "license_file",
  "installed_at": "2026-12-08T14:02:11Z",
  "omega_version": "1.4.0",
  "files": [
    { "path": "risk-analysis/SKILL.md", "sha256": "9f2c…" }
  ],
  "skills": [
    { "name": "risk-analysis", "path": "risk-analysis" }
  ],
  "note": "pinned to the release tag"
}
```

### Field rules

| Field | Required | Rule |
|---|---|---|
| `schema_version` | yes | integer `1`. A reader that sees another value refuses the pack (the loader skips it; `doctor` reports `unsupported_manifest`). |
| `id` | yes | `^[a-z0-9][a-z0-9-]{0,63}$`, equal to the directory name. |
| `source.url` | yes | non-empty string. Never interpreted by a shell. |
| `source.subpath` | yes (nullable) | `null` when the pack root is the repo root. Relative, no `..`, not absolute. |
| `source.ref` | yes | the request as given (`HEAD`, `main`, `v1.4.0`, or a sha). |
| `source.commit` | yes | **40 lowercase hex**. The manifest is invalid without it. |
| `license` | yes | SPDX identifier recorded verbatim after the allowlist check. |
| `license_source` | yes | `manifest` \| `license_file` \| `frontmatter` \| `none`. `none` can only appear if the allowlist was widened to permit it; under the P0 policy it cannot be written. |
| `installed_at` | yes | ISO-8601 UTC, `Z` suffix. |
| `omega_version` | no | `null` when unknown. Informational; never used for gating. |
| `files` | yes | every regular file in the pack, relative forward-slash path, `sha256` lowercase hex. Sorted by `path`. |
| `skills` | yes | one entry per `SKILL.md`; `name` from frontmatter, `path` = the skill's directory. May be empty only for an invalid pack, which validation refuses. |
| `note` | no | string ≤ 500 chars or `null`. |

### Invariants

1. `files` covers the tree exactly: no entry for a file that is not there, no file without an entry. The
   manifest itself is excluded.
2. `skills[].path` is a prefix of at least one `files[].path`.
3. `source.commit` matches `^[0-9a-f]{40}$`.
4. The file is written **last**, by `os.replace` from `<id>.tmp.json`, so its presence means the install
   completed.
5. Unknown keys are preserved on read and dropped on write only if the reader rewrites the manifest; the
   only writer is `upgrade`, which rewrites the whole thing.

### Reader behaviour

| Situation | Loader | `doctor` |
|---|---|---|
| No `.omega-skill.json` | skips the directory | `incomplete_install` |
| Unreadable JSON | skips | `invalid_manifest` |
| `schema_version != 1` | skips | `unsupported_manifest` |
| `source.commit` malformed | skips | `invalid_manifest` |
| `files[]` hash mismatch | **loads** (a changed body is the user's business) | `modified_pack` |
| `license` not in the allowlist | loads if installed before the gate existed | `license_not_allowed` |

The loader is deliberately permissive about content and strict about structure: a manifest that does not
describe an install is not an install. A manifest that describes an install whose bytes changed is still a
real install, and the user is told.

---

## 2. `pack.json` — a distributable pack at the repo root (P4 only)

Not read or written by P0–P3. Present here so P4's build is a schema lookup.

```json
{
  "schema_version": 1,
  "name": "omega-skills",
  "description": "Omega AI's trading skill pack",
  "license": "MIT",
  "skills": [
    { "name": "risk-analysis", "path": "skills/risk-analysis" }
  ]
}
```

| Field | Required | Rule |
|---|---|---|
| `schema_version` | yes | `1` |
| `name` | yes | slug |
| `description` | yes | one line |
| `license` | yes | allowlist identifier |
| `skills` | yes | `{name, path}` per skill; `path` relative to the repo root |

`export --check` (P4 CI) compares the mirror's `skills/` tree against the source repo's
`agent/src/skills/`, by canonicalised `SKILL.md` bytes, and fails on any difference. `pack.json` itself is
not compared — it is the mirror's own descriptor.

---

## 3. What is *not* in a manifest

- No absolute paths. A manifest must survive moving `~/.vibe-trading`.
- No credentials, tokens or authenticated URLs. `source.url` is the URL the user typed.
- No timestamps beyond `installed_at`. No `updated_at`: a pack has one install, and `upgrade` rewrites the
  record rather than appending history. History belongs in the audit log, not here.
- No permission policy. A manifest cannot grant anything; see `../04-contracts.md` §6.
