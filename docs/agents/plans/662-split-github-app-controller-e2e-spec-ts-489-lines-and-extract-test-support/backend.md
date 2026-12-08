# Backend Plan: Split github-app.controller.e2e-spec.ts (489 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
`backend/src/integrations/tests/github-app.controller.e2e-spec.ts` (489 lines) is split into five `github-app.controller.<concern>.e2e-spec.ts` files, each 300 lines or less, over a new `tests/support/github-app-e2e.ts` helper module. No production code changes.

## Context
- Current layout: ~95 lines of imports, constants and helpers (`START`/`CALLBACK`/`SELECT`, `CANARY_CODE`, `MISSING`, `CANARY_STATE`, `INSTALL`, `post`, `resetGithub`, `startState`, `connect`, `expectNoSecrets`, `failuresOf`), then:
  - `describe('GithubAppController (e2e), type enabled')` (lines 98–410), using `useIntegrationsTestApp({ githubApp: true })` with an `afterEach` leak check, and groups `happy path` (~94 lines), `validation` (~42), `checks` (~100), `generic routes` (~35) and `access, caching and CSRF` (~30).
  - `describe('GithubAppController (e2e), type disabled')` (lines 412–489), using `useIntegrationsTestApp()` with a `beforeEach` that seeds an encrypted `github_app` row.
- `support/github-app-flow-helpers.ts` already exports `CANARY_CODE` (same value) and same-named `startState`/`connect`/`resetGithub`, but those take the service-level `GithubAppHarness`; the e2e versions take `IntegrationsTestContext` and go through HTTP, so they need their own module. Reuse `CANARY_CODE` from it.
- Precedent: #661 (commit `b222e29`) split `integrations-github.service.spec.ts` the same way.
- Jest picks up `*.spec.ts` and `*.e2e-spec.ts` (`backend/jest.config.ts`); ESLint `max-lines` is 300.

## Steps

- [01 — Extract HTTP-level GitHub App e2e support](backend/01-extract-github-app-e2e-support.md)
- [02 — Split the spec by concern](backend/02-split-spec-by-concern.md)
- [03 — Verify parity and update docs](backend/03-verify-parity-and-docs.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: lint)
- `backend`: `docker-compose run --rm kerghan_tests yarn test` (unit + e2e specs)
- `backend`: `docker-compose run --rm kerghan_db_tests` (db specs, `make db-tests`)

## Notes
- Security-relevant assertions (no canary/JWT/private-key material in bodies, headers, logs, stored rows or states; CSRF 403; never-cached headers; 401s; forged-installation lockout; rate-limit 503) must be kept verbatim.
- The leak-check `afterEach` must be registered in every enabled-app file; a file that forgets it silently weakens coverage. Wrapping it in a hook makes that a one-line, reviewable call.
- Merging with the similar helpers in `oauth-app.controller.e2e-spec.ts` is out of scope.
- Rebase on `main` first: sibling #653 sub-issues may have added helpers.
