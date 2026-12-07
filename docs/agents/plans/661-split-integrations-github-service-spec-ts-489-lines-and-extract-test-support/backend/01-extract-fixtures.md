# Extract the spec fixtures into support
Create `backend/src/integrations/tests/support/integrations-github-fixtures.ts` (well under 300 lines). Move the file-local declarations of `integrations-github.service.spec.ts` into it, keeping their JSDoc and exporting each one:

- `USER = 1` and `INTRUDER = 2`
- `minted()`: the mint `201` built from `CANARY_INSTALLATION_TOKEN` and `START`, both imported from `integrations-github-harness.ts`
- `stored(harness, row)`
- `ISSUE_REPO`, `ISSUE_NUMBER`, `CANARY_TITLE`, `CANARY_BODY`

Keep the values exactly as they are. The canary strings must still contain `CANARYcanary`, because the safe-logging test asserts against `/CANARYcanary|api\.github\.com|octo-org/`.

## Files to Change
- `backend/src/integrations/tests/support/integrations-github-fixtures.ts`: new file with the shared fixtures
