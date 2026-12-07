# Update docs that cite the old spec
Point the references to the old file name at the new ones:

- `docs/agents/modules/issues/testing.md` (row 4, the least-permission token check): cite `integrations/tests/integrations-github.service.issues.spec.ts` with the same test name.
- `docs/agents/modules/issues/required-tests.md` (security row): replace `integrations-github.service.spec.ts` with `integrations-github.service.issues.spec.ts`.

Document `support/integrations-github-fixtures.ts` in `docs/agents/modules/integrations.md` next to the other test support files, if that doc lists them. Otherwise add one line describing it as the shared fixtures for the `integrations-github.service.<concern>.spec.ts` files. Re-run `grep -rn "integrations-github.service.spec" docs backend` to confirm no stale references are left.

## Files to Change
- `docs/agents/modules/issues/testing.md`: update the cited spec file
- `docs/agents/modules/issues/required-tests.md`: update the cited spec file
- `docs/agents/modules/integrations.md`: mention the new fixtures support file
