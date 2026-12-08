# Extract the GitHub client test harness

Create `backend/src/integrations/tests/support/github-client-harness.ts` and move the helpers from lines 1–79 of `github-client.service.spec.ts` into it, unchanged and exported:

- the constants `CANARY`, `CANARY_OAUTH`, `CANARY_CODE`, `CANARY_CLIENT_SECRET`, `CANARY_VERIFIER`, `CLIENT_ID` and `REDIRECT_URI`;
- the helpers `exchangeRequest()`, `revokeRequest()`, `expectNoCanary()`, `reply()` and `thrown()`.

Keep the JSDoc on each helper, so it still passes the repo's lint. Update `thrown()`'s fallback message so it no longer names only `getUser`, because `send` uses it too. Keep the throw itself.

Optionally add a `useGithubClientFetch()` helper. It would register the `beforeEach` that builds `new GithubClientService()` and spies on `globalThis.fetch`, the `afterEach` that calls `jest.restoreAllMocks()`, and return accessors for the service and the spy. This removes the duplicated setup across the split specs. If you add it, every spec that spies on fetch must use it, so restore can't be forgotten.

Before adding anything, check `tests/support/` on an up-to-date `main` for an existing equivalent, and reuse it if one exists. The file must stay at 300 lines or less.

## Files to Change
- `backend/src/integrations/tests/support/github-client-harness.ts`: new. Holds the shared constants, builders, assertions and the optional fetch setup.
