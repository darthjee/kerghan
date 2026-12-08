# Backend Plan: Split oauth-app.controller.e2e-spec.ts (424 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
`backend/src/integrations/tests/oauth-app.controller.e2e-spec.ts` has 424 lines, which is over the
300-line `max-lines` limit. It has two top-level `describe` blocks:

- `type enabled` (`useIntegrationsTestApp({ oauthApp: true })`), with an `afterEach` that checks
  stored `metadata`/`secretHint` for leaks, and six nested groups: `happy path`,
  `start validation and checks`, `state`, `callback error mapping`, `generic routes`, and
  `access, caching and CSRF`.
- `type disabled` (`useIntegrationsTestApp()`), with a `beforeEach` that seeds an encrypted
  `oauth_app` row, and console-spy assertions (`inspect(spies.info.mock.calls)`).

Lines 1–90 are shared code: imports, constants, `start`/`callback`/`startState`/`connect` and
`expectNoCanary`. The split copies the precedent from #662: `support/github-app-e2e.ts` plus
`github-app.controller.<concern>.e2e-spec.ts`.

## Context
Part of Epic #653. Only test code changes. Every `it` / `it.each` row and every assertion must
survive the split, the security-relevant ones in particular: canary/no-leak checks, token
revocation, state replay and cross-user state, the abuse-guard failure count, the rate limit, 401,
CSRF, and the never-cached headers.

## Steps

- [01 — Record the baseline](backend/01-record-baseline.md)
- [02 — Extract support/oauth-app-e2e.ts](backend/02-extract-support.md)
- [03 — Split the type-enabled specs](backend/03-split-enabled-specs.md)
- [04 — Split the type-disabled spec and remove the original](backend/04-split-disabled-spec.md)
- [05 — Document the helper and verify](backend/05-document-and-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint`, `docker-compose run --rm kerghan_tests yarn test` and the e2e suite (CI job: `backend_tests`)
- `backend` db specs: `docker-compose run --rm kerghan_db_tests` (`make db-tests`) (CI job: `backend_db_tests`)

## Notes
- Never run `yarn`/`node` on the host. Use `docker-compose` only.
- `support/github-app-e2e.ts` already exports `MISSING` and `CANARY_STATE` with the same values.
  Reuse them, either by importing them or by hoisting them to a neutral shared support module,
  instead of declaring them a third time. Do not import github-app–specific helpers
  (`startState`, `connect`, `post`), because their routes and response fields differ
  (`redirectUrl` vs `authorizeUrl`).
- Every enabled-type file must register the shared leak-check hook. Dropping it from any file
  counts as weakening an assertion.
