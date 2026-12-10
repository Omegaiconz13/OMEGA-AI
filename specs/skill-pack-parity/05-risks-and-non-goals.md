# 05 — Risks and non-goals

## Non-goals (with the reason each is refused)

| Not building | Why |
|---|---|
| **Paid skill marketplace** | Needs custody of funds and a billing relationship with a publisher. Both contradict the local-first contract and would put money in a second place. |
| **Credit metering / usage billing** | Same. The audit log records what happened for the user's benefit; it is not an invoice. |
| **Wallet, custody, fiat on-ramp, x402 agent payments** | Money movement stays in the broker adapters behind the existing fail-closed order guard. No new balance, no second source of truth. |
| **Vendoring external packs into `agent/src/skills`** | That directory ships inside the installed package. Writing there breaks read-only installs, collides with `git pull`, and turns `remove` into a source-control operation. |
| **A committed mirror of the 91 packs** | P0 makes this repo installable by git URL with `--subpath agent/src/skills`. A mirror duplicates 91 directories and needs a drift gate to stay honest; it is P4, and only when a second publisher appears. |
| **A remote registry service** | `git` is the registry. An `owner/repo[@skill]` shorthand plus a URL covers discovery without a service to run, secure and pay for. |
| **Automatic skill updates on boot** | An install is a user action. Upgrading on boot means a network fetch decides what the agent can do, which is precisely the property this plan is trying to keep auditable. |
| **Per-pack code execution** | A skill is text. No `install.sh`, no `postinstall`, no import of pack-provided Python. A pack that needs code needs a tool, and a tool goes through review and the tier gate. |
| **A fifth permission tier** | The four frozen tiers already cover the space. A per-skill scale would create a second, weaker enforcement path. |

## Risks

### R1 — A malicious pack shadows a high-value skill

**Failure mode:** someone installs a pack whose `name: risk-analysis` replaces the builtin, and the router
now serves attacker-written instructions for a trading decision.

**Guard:** shadowing is reported by `list` and by `doctor`, and the manifest records `source_url` /
`source.commit` so the origin is known. Shadowing is *allowed* because blocking it would break the user's
right to override their own agent — but it is never silent.

**Residual risk:** accepted, visible. A user who installs a pack and ignores the shadow warning has made a
choice; the audit log and the manifest make it a reversible, attributable one.

### R2 — The licence gate is a string match, not legal advice

**Failure mode:** a `LICENSE` file that says MIT in the first line and adds a non-commercial restriction
below it passes the gate.

**Guard:** the gate is an **allowlist plus a refusal**, not a classifier. SPDX identifiers from
`package.json` / `pyproject.toml` / frontmatter are trusted only when they match the allowlist exactly;
free-text `LICENSE` detection is limited to exact known identifiers, and anything ambiguous is refused.
Refusal is the default, so the failure is "could not install", not "installed the wrong thing".

**Residual risk:** a determined publisher can mislabel. The manifest records the resolved licence and the
source commit, so the mislabel is auditable after the fact.

### R3 — `git` as a subprocess is a shell-shaped hole

**Failure mode:** a crafted URL or `--id` escapes into a shell.

**Guard:** no shell. `subprocess.run([...], shell=False)` with an argv list; `--id` validated against
`[a-z0-9][a-z0-9-]{0,63}`; `--subpath` rejected if it contains `..`, is absolute, or resolves outside the
clone; `--ref` passed as a single argv element after `--`. Cloned trees are scanned for symlinks that
escape the staging directory and for file-count / byte caps before anything is committed.

### R4 — Installs make the catalog unbounded and the context budget regresses

**Failure mode:** twenty packs installed, the routed catalog balloons, hit@5 degrades, and the 3,871-char
win evaporates.

**Guard:** installed skills are ordinary `Skill` objects, so the existing body budget and shedding apply
unchanged. `doctor --routing-eval` runs the 40 fixed cases against the *current* catalog, so a regression
is a number, not a feeling.

### R5 — Partially installed packs

**Failure mode:** the process dies between copying files and writing the manifest; the loader half-loads a
pack.

**Guard:** stage in a temp directory, validate, then rename into place, writing `.omega-skill.json` last.
A directory with no manifest is skipped by the loader and reported as `incomplete_install` by `doctor`.
`upgrade` and `add` are idempotent because they always re-stage from scratch.

### R6 — Two live copies of a skill diverge

**Failure mode:** a user edits `~/.vibe-trading/skills/external/foo/bar/SKILL.md`, `upgrade` overwrites it,
the edit is lost.

**Guard:** `doctor` reports any pack whose `files[]` hashes no longer match, so the divergence is visible
before an upgrade. `upgrade` refuses to overwrite a modified pack without `--force`. There is no merge;
the manifest is the baseline, not a three-way base.

### R7 — Export layouts rot as the target agents change

**Failure mode:** Claude Code, Codex, OpenClaw or Hermes renames its skills directory; `export` writes to a
path the target no longer reads.

**Guard:** the target layout table lives in one place, each target has a fixture test, and `--check` exists
so a mirror's CI fails on drift. Only the Claude Code layout is confirmed at plan time; the other three are
verified against their docs in P1.2 before the command ships.

### R8 — The plan quietly becomes a second skill system

**Failure mode:** `skillpack.py` grows its own loader, its own scoring, its own precedence, and the router
and the exporter disagree about what is live.

**Guard:** contract §7 requires export to read through `SkillsLoader`. `skillpack.py` may read raw
frontmatter only to *validate* a staged pack before it is committed, never to answer "what skills exist".

## Where this plan could be wrong

- **The five extra frontmatter keys may be too many.** `license` and `version` earn their keep; `source_url`
  / `source_ref` duplicate the manifest and exist so an exported file carries its own provenance.
  `permission_tier` is display-only. If review says four are enough, drop `permission_tier` and the plan
  loses one paragraph and no behaviour.
- **`owner/repo[@skill]` shorthand assumes GitHub.** Any git URL works for `add`; the shorthand is a
  convenience with one documented default host, not a second protocol.
- **P1.2 is the only genuinely uncertain estimate.** If a target's documented layout is not a
  `skills/<name>/SKILL.md` tree, its adapter is a real task rather than a table row.
