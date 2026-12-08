# Update references and verify counts

Update every place that names the old file so it points at the new specs:

- `backend/src/integrations/tests/support/github-builders.ts` (JSDoc, line ~36): "The contract spec (`integrations-github.contract.spec.ts`) keeps the two in step." Change it to name the `integrations-github.contract.*.spec.ts` specs.
- `docs/agents/modules/issues/required-tests.md` (line ~49, fidelity contract row): change it to the issue fidelity spec(s), `integrations-github.contract.issues.spec.ts` (plus `…issue-requests.spec.ts` if it was created).
- `docs/agents/modules/integrations/github-service/issues.md` (line ~80, "Fidelity contract spec"): change it to the same issue spec(s).
- Re-run `grep -rn "integrations-github.contract.spec" .` (excluding `node_modules` and this issue's own issue/plan files) and fix anything else it finds.

If `support/integrations-github-contract.ts` is meant for reuse beyond these specs, document it in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`. If only the contract specs use it, a JSDoc header is enough.

Verify, all through docker-compose:

- `wc -l` on every new or changed spec and support file: 300 or less.
- The new specs together run the same number of tests as the step 01 baseline. Report both numbers in the PR.
- `yarn lint` passes, including no `max-lines` warning on the new files.
- `yarn test` (unit + e2e) and the db specs pass, and backend coverage does not drop.

## Files to Change
- `backend/src/integrations/tests/support/github-builders.ts` — JSDoc reference to the contract spec.
- `docs/agents/modules/issues/required-tests.md` — fidelity contract row.
- `docs/agents/modules/integrations/github-service/issues.md` — "Fidelity contract spec" bullet.
- `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md` — only if the new helper is meant for wider reuse.
