# Document the helper and verify
Extend the **Test support** paragraph in `docs/agents/modules/integrations.md`, right after the GitHub App
e2e sentence. Say that the OAuth App controller e2e specs
(`oauth-app.controller.<concern>.e2e-spec.ts`) share `support/oauth-app-e2e.ts`, list its exports, and
say that every enabled-type spec must call `useOauthAppLeakChecks(ctx)` right after
`useIntegrationsTestApp({ oauthApp: true })`. Update any other doc that mentions
`oauth-app.controller.e2e-spec.ts` by name (grep for it).

Then run lint, unit, e2e and db specs through `docker-compose`. Confirm that:

- every new file is 300 lines or less (`wc -l`);
- the test count matches the step-01 baseline;
- coverage did not drop.

## Files to Change
- `docs/agents/modules/integrations.md` — document `support/oauth-app-e2e.ts`.
