# Split the spec by concern
Replace `github-app.controller.e2e-spec.ts` with these files, each 300 lines or less, moving `describe`/`it` blocks verbatim (only imports and helper references change). Every enabled-app file opens with `const { ctx, spies } = useIntegrationsTestApp({ githubApp: true });` and `useGithubAppLeakChecks(ctx, spies);` inside a `describe('GithubAppController (e2e), type enabled, <concern>')`.

- `github-app.controller.happy-path.e2e-spec.ts` — the `happy path` group (6 tests).
- `github-app.controller.validation.e2e-spec.ts` — the `validation` group (3 `it.each`).
- `github-app.controller.checks.e2e-spec.ts` — the `checks` group (8 tests).
- `github-app.controller.generic-routes.e2e-spec.ts` — `generic routes` (4 tests) and `access, caching and CSRF` (3 `it.each`), as two inner `describe`s.
- `github-app.controller.disabled.e2e-spec.ts` — the `type disabled` suite (1 `it.each` + 4 tests), with its seeded-row `beforeEach` (via `seedGithubAppRow` if extracted). It does not get the leak-check hook (it never had it).

Delete the original file. Regroup only if a file would exceed 300 lines.

## Files to Change
- `backend/src/integrations/tests/github-app.controller.e2e-spec.ts` — deleted.
- `backend/src/integrations/tests/github-app.controller.happy-path.e2e-spec.ts` — new.
- `backend/src/integrations/tests/github-app.controller.validation.e2e-spec.ts` — new.
- `backend/src/integrations/tests/github-app.controller.checks.e2e-spec.ts` — new.
- `backend/src/integrations/tests/github-app.controller.generic-routes.e2e-spec.ts` — new.
- `backend/src/integrations/tests/github-app.controller.disabled.e2e-spec.ts` — new.
