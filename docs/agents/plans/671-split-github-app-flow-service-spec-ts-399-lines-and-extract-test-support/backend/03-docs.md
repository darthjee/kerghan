# Document the shared helpers

In `docs/agents/modules/integrations.md`, add a paragraph next to the existing "OAuth App flow service specs" paragraph, covering:

- The GitHub App flow service specs (`github-app-flow.service.<concern>.spec.ts`: `start`, `callback`, `callback-errors`) share `support/github-app-flow-helpers.ts` and `support/github-app-harness.ts`.
- `useGithubAppFlow(assign, current)` builds `buildGithubAppHarness()` before each test. After each test it asserts that no canary reached a log call, a stored row's `metadata` or `secretHint`, or a GitHub App state row. Every new GitHub App flow service spec must call it.
- `INSTALL` (the default install callback query) and `failures(h, userId)` (the abuse-guard failed-attempt count) come from the same file and must not be redeclared.

Run the full backend checks through docker-compose (`yarn lint`, `yarn coverage`, and the db tests) and confirm that coverage did not drop.

## Files to Change

- `docs/agents/modules/integrations.md`: document the GitHub App flow spec layout and the `useGithubAppFlow` / `INSTALL` / `failures` helpers.
