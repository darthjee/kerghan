# Split the type-disabled spec and remove the original
Move the `type disabled` block into `oauth-app.controller.disabled.e2e-spec.ts`: the
`useIntegrationsTestApp()` context with `spies`, the seeded row (through `seedOauthAppRow` if it was
extracted), the 404-before-validation `it.each`, 401 auth-first, types.json omitting `oauth_app`,
rename+test of an existing row, and delete without a GitHub call (including the `type_disabled` info-log
assertion). Then delete `oauth-app.controller.e2e-spec.ts`.

## Files to Change
- `backend/src/integrations/tests/oauth-app.controller.disabled.e2e-spec.ts` — new.
- `backend/src/integrations/tests/oauth-app.controller.e2e-spec.ts` — deleted.
