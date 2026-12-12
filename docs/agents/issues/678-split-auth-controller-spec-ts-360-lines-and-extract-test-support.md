# Issue: Split auth.controller.spec.ts (360 lines) and extract test support

## Description

`backend/src/auth/tests/auth.controller.spec.ts` has **360 lines**, which makes it hard to read, review and maintain. It is the unit-level `AuthController` spec (controller built directly with mocked `AuthService`, `AccountService`, `ConfigService` and Express `Request`/`Response`), separate from the existing `auth.controller.<area>.e2e-spec.ts` files. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per endpoint or scenario group, using the existing naming `<subject>.<concern>.spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `auth/tests/auth.controller.<area>.e2e-spec.ts`). Natural groups in the current file: access-token cookie `maxAge`, `POST /auth/login.json`, `POST /auth/refresh.json`, `DELETE /auth/logoff.json`, `PATCH /auth/account.json`, `POST /auth/status.json` (including auto-login and client IP resolution).
- **Extracting shared code** into `backend/src/auth/tests/support/`: the repeated setup currently defined at the top of the spec (`authServiceMock`, `authResult`, `requestWith`, `defaultConfigService`, `responseMock`, the controller builder), factories/builders, fixtures and shared behaviors (reusable `it`/`describe` blocks).

Rules:

- Reuse an existing helper in `backend/src/auth/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

## Acceptance criteria

- No resulting spec or helper file is over 300 lines, and the original `auth.controller.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering the subject is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (credential masking/`secretHint`, CSRF, cookies, session/authorization flow, abuse guards, rate limits, trusted-proxy client IP resolution) are neither dropped nor weakened.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/auth.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Context

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.
