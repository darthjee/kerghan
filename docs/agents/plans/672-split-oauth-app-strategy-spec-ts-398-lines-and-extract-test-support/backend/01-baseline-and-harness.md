# Record the baseline and add the strategy harness

Before touching the spec, run it alone through docker-compose with `--json` (e.g. `docker-compose run --rm kerghan_tests yarn jest src/integrations/tests/oauth-app.strategy --json --outputFile=/tmp/before.json`, or read the summary line) and record `numTotalTests`. Put the number in this step's commit message as `Baseline numTotalTests for oauth-app.strategy: <n>.`.

Then add the support code:

1. In `support/github-app-flow-helpers.ts`, make `rejection` generic: `export async function rejection<T extends Error = HttpException>(promise: Promise<unknown>): Promise<T>`, returning `error as T`. Update its JSDoc. Callers that omit the type argument keep `HttpException`.
2. Create `support/oauth-app-strategy-harness.ts` (≤ 300 lines, JSDoc on every export, like the other support files). It contains:
   - `OTHER_CLIENT_ID` (`'Ov23liOther000000000'`) and `OTHER_TOKEN` (`'gho_CANARYcanaryOTHER000000000000000000z9y8'`).
   - The `StrategyHarness` interface (the old `Built`: `strategy`, `github: FakeGithubClient`, `logger` of `jest.Mock`s) and `buildStrategy(config: OauthAppConfig = ENABLED)`. It wires `OauthAppRevocationService` and `OauthAppCodeExchangeService` over the fake client exactly as the old `build()` did.
   - `codePayload()`, built from the shared `CANARY_CODE` and `CANARY_VERIFIER`.
   - `view(metadata = { scopes: ['repo'], clientId: CLIENT_ID })`, with the same uuid and fields as today.
   - `useOauthAppStrategy(assign, current)`, which registers `beforeEach(() => assign(buildStrategy()))` and the `afterEach` that inspects every logger mock call and asserts it does not contain `CANARY_FRAGMENT`.
   - It imports `CLIENT_ID` and `ENABLED` from `oauth-app-flow-harness.ts`, and re-exports what the specs need, so each spec imports from one place.

## Files to Change
- `backend/src/integrations/tests/support/github-app-flow-helpers.ts`: make `rejection` generic, with a default type parameter.
- `backend/src/integrations/tests/support/oauth-app-strategy-harness.ts`: new strategy harness and the `useOauthAppStrategy` shared behavior.
