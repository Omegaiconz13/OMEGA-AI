# Updating Omega AI from Vibe-Trading

Omega AI is a fork of [HKUDS/Vibe-Trading](https://github.com/HKUDS/Vibe-Trading).
The fork keeps product work on its own branch and treats upstream `main` as
read-only, so upstream releases can be merged without rebuilding the product.

## Branch and remote model

| Ref | Meaning |
|---|---|
| `upstream/main` | HKUDS's released branch. Never commit or push here. |
| `omega-ai` | The Omega AI product branch. All fork work lives here. |
| `origin` | `Omegaiconz13/Vibe-Trading`, your public fork. Push only here. |
| `omega-pre-upstream-merge` | Local tag created before the 0.1.20 merge. |

The current repository has both remotes configured: `upstream` is HKUDS and
`origin` is the Omega AI fork. Push the product branch with:

```bash
git push -u origin omega-ai
```

Do not push `omega-ai` to `upstream`; it will be rejected, and it should be.
The fork's `main` stays a mirror of upstream, so GitHub's sync button remains
useful; `omega-ai` is the branch that carries the product.

## Routine update

1. Commit or stash all local work. The update script refuses a dirty tree.
2. Run the script:

   ```bash
   scripts/update-upstream --check
   ```

   `--check` runs the frontend typecheck, the full frontend suite and focused
   backend suites after a successful merge.
3. If the merge stops with conflicts, resolve them while the merge is in
   progress. The script leaves the merge state intact.

## Resolving conflicts without losing the fork

Resolve by ownership, not by "take mine" or "take theirs" across the board:

- **Locale JSON** (`frontend/src/i18n/locales/*.json`): keep upstream keys and
  overlay Omega's values. The 0.1.20 merge used a recursive merge where
  upstream supplied the base and the fork won scalar conflicts.
- **Docs and changelog** (`README*.md`, `CHANGELOG.md`, `guides/`): upstream is
  usually authoritative. Re-apply only the fork's own feature rows.
- **Agent chat, navigation, settings**: adopt upstream unless the fork added a
  named feature. The fork keeps the landing page at `/`, chat at
  `/agent/chat`, charts at `/agent/charts` and the journal at `/journal`.
- **Deleted upstream features**: if upstream removed a backend, remove the
  matching frontend route instead of keeping a page that calls a deleted API.
  Pixel Office was removed for this reason in the 0.1.20 merge.
- **Fork-only features** (Vela charts, stored journal, LSE Data, landing/legal):
  keep the code and re-apply the small integration points (router, navigation,
  API registrations, i18n keys).

After resolving, run:

```bash
git diff --name-only --diff-filter=U      # should be empty
grep -rIn '^<<<<<<< \|^>>>>>>> ' --exclude-dir=.git --exclude-dir=node_modules .
cd frontend && npx tsc -b && npm run test:run
```

Then stage and commit the merge.

## Version and identity after a merge

Upstream bumps `pyproject.toml` and `frontend/package.json`. Update the fork's
single identity surface as part of the merge:

- `frontend/src/lib/site.ts` — product name, version, support and repository.
- `frontend/src/i18n/locales/*.json` — `app.version` in every locale.
- `frontend/index.html` and `frontend/public/{robots.txt,sitemap.xml}` — build
  metadata. Regenerate with `SITE_URL=https://<your-domain> npm run sitemap`.

## Verification checklist

- [ ] `git status` is clean and the merge commit has two parents.
- [ ] `npx tsc -b` passes.
- [ ] The full frontend suite passes.
- [ ] Focused backend suites pass, including journal, charts and loader tests.
- [ ] `/`, `/agent/chat`, `/agent/charts`, `/journal`, `/portfolio` and
      `/settings` load against the backend.
- [ ] The About dialog reports the new version in every locale.
- [ ] No user-facing support link points somewhere the fork cannot answer.

## When upstream releases again

Repeat the routine update. Keeping fork commits small and thematic (brand,
charts, journal, data sources) is what keeps the next merge tractable; a single
6,000-line uncommitted change is what makes it expensive.
