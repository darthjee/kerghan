# Extract support/oauth-app-e2e.ts
Create `backend/src/integrations/tests/support/oauth-app-e2e.ts` (300 lines or less, with JSDoc on every
export, matching `support/github-app-e2e.ts`). Move into it:

- The route constants `START` and `CALLBACK` (`/integrations/oauth_app/{start,callback}.json`).
- The canaries `CANARY_CODE` and `CANARY_NEW_TOKEN`, plus `MISSING` and `CANARY_STATE`, reused rather than
  redeclared (see the Notes in backend.md).
- The request helpers `start(ctx, cookie, body)`, `callback(ctx, cookie, body)`,
  `startState(ctx, body)` and `connect(ctx, label = 'Work')`.
- `expectNoCanary(response)`.
- `useOauthAppLeakChecks(ctx)`: registers the current enabled-type `afterEach`, which asserts that no
  stored row's `metadata`/`secretHint` matches `/CANARYcanary|e5f6.+e5f6/`.
- Optionally, `seedOauthAppRow(ctx)`: the encrypted `oauth_app` row seed from the disabled block's
  `beforeEach`, returning its uuid (the counterpart of `seedGithubAppRow`).

Do not change any helper's behavior. Move the code verbatim and adjust only the import paths.

## Files to Change
- `backend/src/integrations/tests/support/oauth-app-e2e.ts` — new shared support module.
