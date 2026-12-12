# Verify counts, coverage and lint

- Test count: before the split, `grep -cE '^\s*it\('` gives 21 and `grep -cE '^\s*it\.each'` gives 11 on the original file. Across the five new files the sums must be the same. Better still, compare the Jest list of test names (`--listTests` / `--verbose` output of the old file vs. the new files, run through `docker-compose`). It must match exactly.
- Line counts: `wc -l` on each new spec and on `support/github-repo-client-harness.ts`. All must be at 300 lines or less.
- Lint: `docker-compose run --rm kerghan_tests yarn lint`. This includes `max-lines`, unused imports and JSDoc on the harness.
- Specs and coverage: `docker-compose run --rm kerghan_tests yarn coverage`. Backend coverage must not drop. The covered production files do not change.
- Docs: `useGithubRepoClient()` is only meant for `GithubRepoClientService` specs, so no doc change is needed. If the implementer makes it more general, add a short entry to `docs/agents/modules/integrations.md`.

## Files to Change
- None (verification only; `docs/agents/modules/integrations.md` only if the harness is made more general).
