# Backend Plan: Split auth.controller.spec.ts (360 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
`backend/src/auth/tests/auth.controller.spec.ts` (360 lines) is the unit-level `AuthController` spec: it builds the controller directly with `new AuthController(authService, configService, accountService)` over `jest.fn()` doubles and mocked Express `Request`/`Response`. It is separate from the `auth.controller.<area>.e2e-spec.ts` files, which stay untouched. Bring every file to 300 lines or less by moving the shared setup into a module-local harness and splitting the spec into one file per endpoint or scenario group.

## Context
- The top 85 lines are shared setup: `AuthServiceMock` + `authServiceMock(user)`, `REFRESH_TTL_MS` + `authResult(user)`, `requestWith(cookies, { headers, remoteAddress })`, `defaultConfigService()`, `responseMock()`, the outer `beforeEach` (fixture `user` id 1 `darthjee`, fresh `authService` and `res`) and `buildController({ configService, accountService })`.
- No existing helper in `backend/src/auth/tests/support/` covers controller unit doubles. `auth-requests.ts`, `build-auth-test-app.ts` and the others are e2e/supertest or service harnesses. A new helper is needed. Follow the `use*Harness` convention from `support/account-service-harness.ts`: it registers a `beforeEach` and returns getter-backed properties.
- Baseline test count: **25 test cases** (22 `it` blocks plus one `it.each` over 4 values):
  - access-token cookie `maxAge`: 2
  - `POST /auth/login.json`: 1
  - `POST /auth/refresh.json`: 6
  - `DELETE /auth/logoff.json`: 2
  - `PATCH /auth/account.json`: 2
  - `POST /auth/status.json`: active 1, no session 1, pending 1, no cookie 1, auto-login 2, client IP resolution 2 + `it.each` ×4
- Backend ESLint `max-lines` is 300 for source files (`backend/eslint.config.*`).

## Steps

- [01 — Extract the AuthController unit harness](backend/01-extract-auth-controller-harness.md)
- [02 — Split the spec by concern](backend/02-split-spec-by-concern.md)
- [03 — Document the harness and verify](backend/03-document-and-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_tests`)
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`; runs unit and e2e specs)
- `backend`: `docker-compose run --rm kerghan_db_tests` (CI job: `backend_db_tests`, unaffected but must stay green)

## Notes
- Never run `yarn`/`node` on the host. Everything goes through `docker-compose`.
- Rebase on `main` first: sibling sub-issues of Epic #653 may have added helpers to `auth/tests/support/`. Reuse one if it already covers these doubles.
- Production code (`auth.controller.ts`, services) is not modified.
- Security-relevant assertions must survive verbatim: cookie flags (`httpOnly`, `secure`, `sameSite: 'strict'`, paths), cookie clearing on 401, the status response never leaking the auto-login `session`, and trusted-proxy `X-Forwarded-For` hop resolution, including the invalid `KERGHAN_TRUSTED_PROXY_HOPS` fallback.
- No duplicated case is merged, so the count stays at exactly 25.
