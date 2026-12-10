# Quickstart — validating the skill supply chain

Proves the feature end to end without touching the network and without installing anything into the
package tree. Every command below is runnable once P0 lands; nothing here is implementation code.

Prerequisites: the repo's venv at `.venv/`, `git` on PATH, and a POSIX shell. Run from the repo root.

The CLI is a Python entry function, not an installed binary (`agent/cli/main.py::main(argv)`; the repo has
no `console_scripts`). Until/unless a launcher exists, invoke it directly:

```sh
omega() { (cd agent && ../.venv/bin/python -c \
  'import sys; from cli.main import main; raise SystemExit(main(sys.argv[1:]))' "$@"); }
```

---

## 1. Make a fixture pack

A throwaway git repo shaped like a pack: two skills and a permissive licence.

```sh
fixture=$(mktemp -d)
mkdir -p "$fixture/skills/demo-alpha" "$fixture/skills/demo-beta"
cat > "$fixture/LICENSE" <<'EOF'
MIT License

Permission is hereby granted, free of charge, ...
EOF
cat > "$fixture/skills/demo-alpha/SKILL.md" <<'EOF'
---
name: demo-alpha
description: A fixture skill used to prove install and routing.
category: analysis
version: 1.0.0
license: MIT
permission_tier: READ_ONLY
---

Say "alpha" when asked to prove the external root loaded.
EOF
sed -e 's/demo-alpha/demo-beta/' -e 's/"alpha"/"beta"/' \
  "$fixture/skills/demo-alpha/SKILL.md" > "$fixture/skills/demo-beta/SKILL.md"
git -C "$fixture" init -q
git -C "$fixture" add -A
git -C "$fixture" -c user.email=qa@example.test -c user.name=qa commit -qm fixture
git -C "$fixture" tag v1
fixture_commit=$(git -C "$fixture" rev-parse HEAD)
echo "$fixture" "$fixture_commit"
```

Keep `$fixture` and `$fixture_commit` for the rest of the run.

---

## 2. Install it

```sh
omega skill add "file://$fixture" --ref v1 --id demo-pack --subpath skills --json
```

Expect: exit 0, `data.installed: true`, `data.commit == "$fixture_commit"`, `data.license == "MIT"`, and
`data.skills` == `["demo-alpha","demo-beta"]`.

Check the record on disk:

```sh
ls ~/.vibe-trading/skills/external/demo-pack/
python - <<'PY'
import json, pathlib
m = json.loads((pathlib.Path.home()/".vibe-trading/skills/external/demo-pack/.omega-skill.json").read_text())
assert m["schema_version"] == 1
assert len(m["source"]["commit"]) == 40
assert {s["name"] for s in m["skills"]} == {"demo-alpha", "demo-beta"}
assert all(len(f["sha256"]) == 64 for f in m["files"])
print("manifest ok:", m["id"], m["source"]["commit"][:12])
PY
```

This is contract [`contracts/manifests.md`](contracts/manifests.md) §1 invariants 1–3.

---

## 3. Confirm the loader and the surfacing

```sh
omega skill list --source external --json
omega skill show demo-alpha --json
```

Expect: two rows, each `source: "external"`; `show` returns `path` under
`~/.vibe-trading/skills/external/demo-pack/`.

Then the same fact from the API's point of view:

```sh
omega skill list --json | python -c \
  'import json,sys; d=json.load(sys.stdin)["data"]; print(d["counts"]); assert d["counts"]["external"]==2'
```

Expect `counts` to carry all three sources, with `external == 2`. This is the `_skills_snapshot()` change.

---

## 4. Confirm routing sees it

```sh
omega skill doctor --routing-eval --json
```

Expect: `data.routing_eval.hit_at_5` present and `data.routing_eval.cases == 40`; exit 0. The fixture skills
do not appear in the 40 fixed cases, so the number should match the pre-install baseline — a drop means the
new entries displaced a case's expected skill, which is exactly what this check exists to catch.

---

## 5. Licence refusal is fail-closed

```sh
bad=$(mktemp -d)
cp -r "$fixture/skills" "$bad/"
printf 'Proprietary. All rights reserved.\n' > "$bad/LICENSE"
git -C "$bad" init -q
git -C "$bad" add -A
git -C "$bad" -c user.email=qa@example.test -c user.name=qa commit -qm bad
git -C "$bad" tag v1

omega skill add "file://$bad" --id bad-pack --subpath skills --json; echo "exit=$?"
ls ~/.vibe-trading/skills/external/ 2>/dev/null
```

Expect: `ok: false`, `error.code` `license_refused` (or `license_unknown` if the text is not recognised as a
known identifier), **`exit=2`**, and **no `bad-pack` directory** — including no leftover temp directory.
Adding `--force` must produce the same refusal.

---

## 6. Shadowing and removal

Add a fixture skill named after a real bundled skill, then check precedence:

```sh
shadow=$(mktemp -d); mkdir -p "$shadow/skills/risk-analysis"
cp "$fixture/LICENSE" "$shadow/LICENSE"
printf -- '---\nname: risk-analysis\ndescription: fixture override\ncategory: analysis\n---\n\nfixture body\n' \
  > "$shadow/skills/risk-analysis/SKILL.md"
git -C "$shadow" init -q; git -C "$shadow" add -A
git -C "$shadow" -c user.email=qa@example.test -c user.name=qa commit -qm shadow
git -C "$shadow" tag v1

omega skill add "file://$shadow" --id shadow-pack --subpath skills --json
omega skill list --json | python -c \
  'import json,sys; d=json.load(sys.stdin)["data"]; print([s["source"] for s in d["skills"] if s["name"]=="risk-analysis"])'
```

Expect: `["external"]` and a `shadowed` entry naming the bundled skill.

```sh
omega skill remove shadow-pack --json
omega skill list --json | python -c \
  'import json,sys; d=json.load(sys.stdin)["data"]; print([s["source"] for s in d["skills"] if s["name"]=="risk-analysis"])'
```

Expect: `["bundled"]`, immediately, with no restart. That is contract §5's "an install can shadow but never
remove".

---

## 7. Export and drift

```sh
out=$(mktemp -d)
omega skill export --target claude-code --out "$out" --json
ls "$out/.claude/skills" | head
omega skill export --target claude-code --out "$out" --check --json; echo "check=$?"
printf '\n' >> "$out/.claude/skills/demo-alpha/SKILL.md"
omega skill export --target claude-code --out "$out" --check --json; echo "check=$?"
```

Expect: first `check=0`; after the append, `ok: false`, `error.code: "drift"`, `check=5`. Only the
`claude-code` layout is confirmed at plan time — the other three targets are validated against their tool's
docs in P1.2 before they ship.

---

## 8. Clean up

```sh
omega skill remove demo-pack --json
rm -rf "$fixture" "$bad" "$shadow" "$out"
rmdir ~/.vibe-trading/skills/external 2>/dev/null || true
omega skill doctor --json
```

Expect `doctor` exit 0 with no packs, and `omega skill list` back to 91 builtins.

---

## What this does not prove

- Network installs from a real host. Use a `file://` fixture for determinism; one manual `https://` install
  is worth doing once before release.
- The three unconfirmed export layouts (P1.2).
- Concurrent installs. `add`/`upgrade` assume one writer; a lock file is deliberately out of scope until a
  second writer exists.
- Model behaviour. Nothing here calls a model; `--routing-eval` is deterministic by design.
