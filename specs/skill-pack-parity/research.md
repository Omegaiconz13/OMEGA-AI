# Research — Phase 0

Eleven unknowns extracted from the plan's Technical Context, each resolved. Format:
**Decision / Rationale / Alternatives considered**.

---

## R-1 Where does the distributable skill pack live?

**Decision:** this repository *is* the pack. A consumer installs it with
`omega skill add <this-repo-url> --subpath agent/src/skills --ref <tag>`.

**Rationale:** the 91 packs already live at `agent/src/skills/*/SKILL.md` in exactly the layout a pack
needs. A separate repository would duplicate 91 directories and require a CI job whose only purpose is to
prove the duplicate has not drifted — pure carrying cost for a single publisher. `--subpath` already
exists in the `add` grammar, so the install path is a flag rather than a second product.

**Alternatives considered:** a committed mirror repository (deferred to P4, only when a second publisher
appears); an npm/PyPI package (adds a registry account and a publish step for text files); an HTTP tarball
(loses the commit pin that makes an install auditable).

---

## R-2 Mirror the 91 packs into `skills/` in this repo?

**Decision:** no. `agent/src/skills` is the single source of truth.

**Rationale:** a mirror inside the same repo is two copies with no mechanism keeping them equal, and the
first thing anyone would add is a `--check` gate — which is a CI job to defend a copy nobody needed. P0
removes the copy instead, which removes the gate.

**Alternatives considered:** commit a `skills/` symlink tree (breaks on Windows checkouts and inside the
built package); generate `skills/` at build time (still a second tree in the sdist).

---

## R-3 Licence gate: detect, or allowlist?

**Decision:** allowlist, fail closed. MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, MPL-2.0, 0BSD,
CC0-1.0, Unlicense. Anything else — including "looks like MIT" — is refused, exit 2.

**Rationale:** a detector that says "probably permissive" is a legal opinion delivered by a regex. An
allowlist makes the failure mode "I could not install this", which is recoverable, instead of "I installed
a non-redistributable pack", which is not. The allowlist is a module constant, so widening it is a review,
not a code change.

**Alternatives considered:** a `licensee`/`licensecheck` dependency (new runtime dependency, and still a
heuristic); trusting the publisher's frontmatter alone (a field the publisher controls, checked by nobody);
warning-and-continue (defeats the gate's purpose).

---

## R-4 Where do external packs install?

**Decision:** `~/.vibe-trading/skills/external/<id>/` — user space, beside `USER_SKILLS_DIR`.

**Rationale:** `agent/src/skills` ships inside the installed package; writing there breaks read-only
installs, collides with `git pull`, and makes `remove` a source-control operation. `USER_SKILLS_DIR`
already established that authored content lives in `~/.vibe-trading/skills/`, so `external` is a sibling
and `user` keeps its precedence over it.

**Alternatives considered:** vendoring into `agent/src/skills/external/` as Minara does (rejected for the
reasons above); a single global `packages.json` index anywhere (a second file to keep consistent with the
directories it describes).

---

## R-5 Precedence order?

**Decision:** `user > external > bundled`. Iteration order in `_load()` becomes
`(user, external, bundled)`.

**Rationale:** the existing first-wins loop already implements "the earlier root overrides the later one".
User above everything preserves the documented escape hatch ("my version wins"). External above bundled is
what makes an install *do* something — a pack that could never shadow a builtin would be inert for the
one case people install packs for.

**Alternatives considered:** `external > user` (a third-party pack could silently override a skill the user
wrote — the wrong direction to lose an argument); `bundled > external` (installs become invisible whenever
a name collides, which makes the feature feel broken); refusing collisions entirely (removes the override
use case and forces pack authors to guess a unique name).

---

## R-6 Manifest format and location?

**Decision:** JSON, `.omega-skill.json`, inside the installed pack directory, written last by atomic
rename. Schema version 1.

**Rationale:** it sits next to the thing it describes, so copying or deleting the directory moves the
record with it — no index to rebuild, no orphan rows. JSON because the repo already emits JSON for `--json`
output and the stdlib parses it. Written last so a crash leaves an obviously incomplete pack.

**Alternatives considered:** TOML (needs a parser for a file only our code reads); a single
`~/.vibe-trading/skills/installs.json` (one row per pack, but now the directories and the index can
disagree); a sidecar per *skill* rather than per pack (a 40-skill pack becomes 40 records describing one
install).

---

## R-7 Git via subprocess or a library?

**Decision:** `subprocess.run([...], shell=False)`, argv list, no shell. If `git` is not on PATH, the
command fails closed with `git_unavailable`.

**Rationale:** one dependency avoided, and the clone depth / ref behaviour is exactly what the user's own
git does. The attack surface is managed by never using a shell, validating `--id` against
`[a-z0-9][a-z0-9-]{0,63}`, rejecting `..` and absolute `--subpath`, and passing `--ref` as one argv element
after `--`.

**Alternatives considered:** `dulwich` or `pygit2` (a new runtime dependency for one operation, and a
second git implementation whose edge cases differ from the user's); a `pip install git+…` wrapper (installs
code, which this plan explicitly forbids).

---

## R-8 Which export targets, and is export live or file-based?

**Decision:** four targets — `claude-code`, `codex`, `openclaw`, `hermes` — file-based copy under `--out`,
plus `--check` for drift. No live sync, no symlinks, no daemon.

**Rationale:** those four are the agents Minara documents its pack working in, so the claim being matched is
concrete. File copy is inspectable and reversible; a symlink would let an upgrade change another agent's
behaviour without that agent's next start.

**Alternatives considered:** an MCP skills server (each target would need MCP support; a much larger
surface); symlinking `USER_SKILLS_DIR` into `~/.claude/skills` (hidden coupling, and breaks when a target
rewrites its own directory).

---

## R-9 Scope of `permission_tier` on a skill?

**Decision:** advisory metadata only. It is displayed and warned about; it never gates a tool call. An
unknown value renders as `ALWAYS_CONFIRM`. Enforcement stays in `agent/src/product/tool_policy.py`.

**Rationale:** a skill is text a third party wrote. If a skill file could declare its own tier, installing
a pack would be a privilege-escalation primitive — declare `READ_ONLY` and the pack's instructions run
without confirmation. Keeping enforcement tool-level means the worst a pack can do is write text the model
reads.

**Alternatives considered:** enforcing the declared tier at load (the escalation above); dropping the key
entirely (loses a useful "this skill will ask before doing anything" label); a per-pack policy file (a
second policy system beside the frozen one).

---

## R-10 How is skill quality measured?

**Decision:** reuse `agent/src/product/routing_eval.py` behind `omega skill doctor --routing-eval`. No new
benchmark harness.

**Rationale:** hit@5 over 40 fixed cases already exists, costs no model calls, and answers the question
distribution actually raises: "does the catalog still route correctly now that a pack is installed?" A
model-graded benchmark would measure something else, cost money, and need a baseline.

**Alternatives considered:** porting `Minara-AI/crypto-skill-benchmark` (a model-graded eval with its own
harness and cost); a new curated suite (duplicates the 40 cases with less coverage).

---

## R-11 How does the command reach the user?

**Decision:** a new `agent/cli/commands/skills.py` exposing `register(subparsers)`, called from
`agent/cli/commands/parser.py::build_parser()`, next to the nine existing `*_parser` modules. No
`console_scripts` entry is added.

**Rationale:** the repo has no `[project.scripts]` / `console_scripts` anywhere; the CLI is a Python entry
function (`agent/cli/main.py::main(argv)`). Adding a packaging entry point would be a distribution change
nobody asked for, and would create a second way to start the same program.

**Alternatives considered:** adding `[project.scripts]` (a packaging change with install-time
consequences); a standalone script in `scripts/` (bypasses the shared parser, help text and error
handling).
