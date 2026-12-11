# Split the spec by method

Move every test, unchanged in assertions and names, into one of four files. Each file wraps its tests in `describe('OauthAppStrategy', …)` (with a nested `describe('<method>', …)` where the original had one), declares `let built: StrategyHarness;`, and calls `useOauthAppStrategy((h) => { built = h; }, () => built)`, so every file keeps the canary-log `afterEach`. Tests that build a disabled strategy (`buildStrategy({ enabled: false })`) keep doing so locally, as today.

| File | Tests moved |
| --- | --- |
| `oauth-app.strategy.spec.ts` (rewritten) | `is the redirect-only oauth_app type`, `is enabled only with the server config`, `rejects a pasted credential`, `describe('parseSecretPayload')`, `describe('describeMetadata')`, `masks as gho_… plus the last 4 characters` |
| `oauth-app.strategy.validate.spec.ts` | All of `describe('validate')`, including every `it.each` table |
| `oauth-app.strategy.test-connection.spec.ts` | All of `describe('test')`, keeping the `stored` secret built from `CANARY_OAUTH_TOKEN` |
| `oauth-app.strategy.on-delete.spec.ts` | All of `describe('onDelete')`, including both `it.each` tables |

Replace the local `CLIENT_ID`, `OTHER_CLIENT_ID`, `CANARY_CLIENT_SECRET`, `CANARY_CODE`, `CANARY_VERIFIER`, `OTHER_TOKEN`, `ENABLED`, `build`, `codePayload`, `view` and `rejection` with imports from the support files. `rejection` comes from `support/github-app-flow-helpers.ts`, with an explicit type argument wherever the test reads fields of a non-HTTP error (e.g. `rejection<CredentialInvalidError>(…)`). Remove every import that becomes unused so lint stays clean.

## Files to Change
- `backend/src/integrations/tests/oauth-app.strategy.spec.ts`: keep only the identity, payload, metadata and masking tests, using the harness.
- `backend/src/integrations/tests/oauth-app.strategy.validate.spec.ts`: new, the `validate` tests.
- `backend/src/integrations/tests/oauth-app.strategy.test-connection.spec.ts`: new, the `test` tests.
- `backend/src/integrations/tests/oauth-app.strategy.on-delete.spec.ts`: new, the `onDelete` tests.
