# Extract HTTP-level GitHub App e2e support
Create `backend/src/integrations/tests/support/github-app-e2e.ts` (300 lines or less) and move into it, unchanged in behavior, the spec's file-local code:

- Constants: `START`, `CALLBACK`, `SELECT`, `MISSING`, `CANARY_STATE`, `INSTALL`. Re-export `CANARY_CODE` from `./github-app-flow-helpers.js` instead of redefining it.
- Helpers, keeping their JSDoc: `post(ctx, path, cookie, body)`, `resetGithub(ctx)`, `startState(ctx, body, cookie?)`, `connect(ctx, label?)`, `expectNoSecrets(response)`, `failuresOf(ctx)`. Give them names that do not clash with `github-app-flow-helpers.ts` when both are imported (e.g. `resetGithubApp`, `startAppState`, `connectApp`), or keep the names if no spec imports both — pick one and stay consistent.
- A hook `useGithubAppLeakChecks(ctx, spies)` that registers the enabled suite's current `afterEach` verbatim: no `eyJ` / `PRIVATE KEY` in `inspect(...)` of every spy's calls (depth 10), no `CANARY_FRAGMENT` in stored rows' `metadata`/`secretHint`, no `CANARY_FRAGMENT` in `ctx.githubAppStates.rows`. Type `spies` the same way `useIntegrationsTestApp` returns it.
- A `seedGithubAppRow(ctx, overrides?)` builder for the disabled suite's encrypted `github_app` row (encrypts `{ installationId: 12345678 }` with `IntegrationsEncryptionService`, saves the same columns, returns the uuid). Keep it here only if it reads better than inline; otherwise leave it in the disabled spec.

## Files to Change
- `backend/src/integrations/tests/support/github-app-e2e.ts` — new: constants, HTTP helpers, leak-check hook, optional row seeder.
