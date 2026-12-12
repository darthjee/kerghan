# Extract the token-cache test harness

Create `backend/src/integrations/tests/support/installation-token-cache-harness.ts` (300 lines or less, JSDoc on every export, the same as the other support files). It holds:

- `HOUR`. Re-export or import `USER` from `integrations-github-fixtures.ts` and `MINT_PATH` from `integrations-github-contract.ts` instead of redefining them.
- A parameterised mint `201` builder, `(token = CANARY_INSTALLATION_TOKEN, lifetimeMs = HOUR) => Response`, with `expires_at` measured from `START`. Give it a name that does not clash with the fixtures' `minted()`, or import it under an alias in the specs.
- `paths()`: the pathnames of `fetchCalls()`. `mints()`: the number of calls to `MINT_PATH`.
- A setup hook, for example `useInstallationTokenCache()`, modelled on `useGithubRepoClient()`. It calls `installNoNetworkGuard()` and registers a `beforeEach` that builds `buildGithubServiceHarness()` and seeds `{ type: 'github_app' }`. It returns an accessor object exposing `harness`, `row`, `list()` (`harness.service.listRepositories(USER, row.id, 1)`), `okPage()` (one installation listing page through `replyOnce`) and `stored()`. Use getters, because the values change on each `beforeEach`.

Check `tests/support/` on an up-to-date `main` first. If a sibling issue already added an equivalent helper, extend it instead of adding a new one.

## Files to Change
- `backend/src/integrations/tests/support/installation-token-cache-harness.ts`: new file, the shared setup and builders.
