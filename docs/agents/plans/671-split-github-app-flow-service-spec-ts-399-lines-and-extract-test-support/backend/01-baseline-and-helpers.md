# Capture the baseline and add the shared helpers

Before changing anything, record the baseline on the unchanged spec through docker-compose:

```bash
docker-compose run --rm kerghan_tests yarn jest src/integrations/tests/github-app-flow.service --json --outputFile=/tmp/before.json
```

Keep `numTotalTests` and the sorted list of `assertionResults[].fullName`. Run it the same way after step 02 and compare. Both must match exactly. Write the outputs inside the container, or in a path that is not committed.

Then add the following exports to `support/github-app-flow-helpers.ts`, each with a JSDoc in the style of the file:

- `export const INSTALL = { installationId: 12345678, setupAction: 'install' as const };`: the default callback query for an installation.
- `export function failures(h: GithubAppHarness, userId = OWNER): number`: returns `h.guard.state.get(userId)?.failedAttempts ?? 0`.
- `export function useGithubAppFlow(assign: (h: GithubAppHarness) => void, current: () => GithubAppHarness): void`, mirroring `useOauthAppFlow` in `support/oauth-app-flow-harness.ts`:
  - `beforeEach`: `assign(buildGithubAppHarness())`.
  - `afterEach`: with `const h = current()`, the three current assertions, moved unchanged:
    - `inspect(Object.values(h.logger).flatMap((mock) => mock.mock.calls), { depth: 10 })` does not contain `CANARY_FRAGMENT`;
    - `JSON.stringify(h.repo.rows.map((row) => [row.metadata, row.secretHint]))` does not contain it;
    - `JSON.stringify(h.states.rows)` does not contain it.

Change the `GithubAppHarness` import from type-only to a value import that also takes `buildGithubAppHarness`, from `./github-app-harness.js`. The file must stay at 300 lines or less (about 150 expected).

## Files to Change

- `backend/src/integrations/tests/support/github-app-flow-helpers.ts`: add `INSTALL`, `failures` and `useGithubAppFlow`.
