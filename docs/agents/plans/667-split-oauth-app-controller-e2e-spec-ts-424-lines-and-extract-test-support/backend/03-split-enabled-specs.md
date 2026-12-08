# Split the type-enabled specs
Create one file per nested group of the `type enabled` block. Each file opens with
`const { ctx } = useIntegrationsTestApp({ oauthApp: true });` followed right away by
`useOauthAppLeakChecks(ctx);`, then holds the group's tests, moved verbatim:

- `oauth-app.controller.happy-path.e2e-spec.ts`: types.json listing, start authorize URL, callback
  create (201), callback replace (200) with revocation, and literal-path routing.
- `oauth-app.controller.validation.e2e-spec.ts`: both `it.each` validation tables, the 404 for another
  user's/an admin's integrationId, 400 `INTEGRATION_FLOW_UNSUPPORTED` for a pat target, and 423 cool-off /
  409 duplicate label.
- `oauth-app.controller.state.e2e-spec.ts`: replay, another user's state, and the single exchange for
  parallel callbacks.
- `oauth-app.controller.callback-errors.e2e-spec.ts`: the 6-row error-mapping `it.each` and the 503
  rate limit with `Retry-After`.
- `oauth-app.controller.generic-routes.e2e-spec.ts`: paste-create and paste-replace rejection.
- `oauth-app.controller.checks.e2e-spec.ts`: 401 unauthenticated, never-cached headers, and cross-site 403.

Name each top-level `describe` `OauthAppController (e2e), type enabled, <concern>`. Small groups
(e.g. generic routes) may share a file with a related one if that reads better, but no file may exceed
300 lines.

## Files to Change
- `backend/src/integrations/tests/oauth-app.controller.happy-path.e2e-spec.ts` — new.
- `backend/src/integrations/tests/oauth-app.controller.validation.e2e-spec.ts` — new.
- `backend/src/integrations/tests/oauth-app.controller.state.e2e-spec.ts` — new.
- `backend/src/integrations/tests/oauth-app.controller.callback-errors.e2e-spec.ts` — new.
- `backend/src/integrations/tests/oauth-app.controller.generic-routes.e2e-spec.ts` — new.
- `backend/src/integrations/tests/oauth-app.controller.checks.e2e-spec.ts` — new.
