# Extract the repo-client harness

Create `backend/src/integrations/tests/support/github-repo-client-harness.ts`. It holds what the four `GithubRepoClientService` spec files would otherwise each copy:

- `TOKEN`: the canary `new Secret('ghp_CANARYcanaryCLIENT00000000000000000a1b2')`, unchanged.
- `START`: `new Date('2026-01-01T00:00:00Z')`, unchanged. The `error mapping` Retry-After test needs it, and so does the `classifyRepoResponse` spec.
- A setup function, for example `useGithubRepoClient(): { readonly client: GithubRepoClientService; readonly clock: FakeClock }`. It calls `installNoNetworkGuard()` and registers a `beforeEach` that builds a fresh `FakeClock(START)` and `new GithubRepoClientService(clock)`. It returns an object with getters, so tests always see the instance built for them. Specs call it once at the top of their `describe`, in place of today's inline `installNoNetworkGuard()` / `let clock` / `let client` / `beforeEach`.

Give each export a JSDoc comment, in the same style as `pat-strategy-harness.ts` (the backend lint requires JSDoc). The file stays far below 300 lines (about 50). Do not re-export `github-builders.ts` or `no-network-guard.ts`. Specs keep importing those directly, as today.

## Files to Change
- `backend/src/integrations/tests/support/github-repo-client-harness.ts`: new file, the shared `TOKEN`, `START` and `useGithubRepoClient()` setup.
