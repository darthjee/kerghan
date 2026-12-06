# Verify counts, coverage and docs

- Before the split (on `main`) and after, count the test cases: `grep -cE '^\s*it(\.each)?\(' ` over the old file versus the sum over the new files, and compare the db-tier Jest summary ("Tests: N passed") for the issues sync specs. The totals must match; report both in the PR.
- `wc -l` every new spec and `support/reconcile-harness.ts`: all at 300 lines or less.
- Run through `docker-compose` only: `yarn lint` and `yarn coverage` in `kerghan_tests`, and `make db-tests`. Backend coverage must not drop.
- Document `support/reconcile-harness.ts` in `docs/agents/architecture/backend/testing.md` (or `docs/agents/modules/issues.md`, next to the other issues test support) as the shared setup for `IssuesSyncService` reconcile db-specs.

## Files to Change
- `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/issues.md` — one entry describing `support/reconcile-harness.ts`.
