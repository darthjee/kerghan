# Verify test count, assertions, coverage and docs

- Run `wc -l` on every new or changed file. Each must be 300 lines or less.
- Run the new specs with `--verbose` through docker-compose (`yarn test src/auth/tests/admin.controller --verbose`, which also picks up `default-user`). Check that the count, minus the default-user tests, equals the baseline from step 01.
- Diff the moved `expect(...)` lines against the original (for example, `git show main:backend/src/auth/tests/admin.controller.e2e-spec.ts | grep -c expect` against the sum over the new files). No assertion may be dropped or weakened.
- Run `yarn lint`, `yarn coverage` and the db tests through docker-compose. Coverage must not drop.
- Add a short entry for `support/admin-e2e.ts` (`registerAndLogin`, `useAdminCaller`) to `docs/agents/architecture/backend/testing.md`, next to the existing `support/` helper entries, so future admin endpoint specs reuse it.

## Files to Change
- `docs/agents/architecture/backend/testing.md`: document the new helper.
