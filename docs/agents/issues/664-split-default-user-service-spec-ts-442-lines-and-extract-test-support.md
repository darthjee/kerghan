# Issue: Split default-user.service.spec.ts (442 lines) and extract test support

## Description

`backend/src/auth/tests/default-user.service.spec.ts` has **442 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per method, endpoint or scenario group, using the existing naming `<subject>.<concern>.spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `auth/tests/password-reset.service.<area>.spec.ts`).
- **Extracting shared code** into `backend/src/auth/tests/support/`: repeated setup (service builders, harnesses), factories/builders, fixtures and shared behaviors (reusable `it`/`describe` blocks).

Rules:

- Reuse an existing helper in `backend/src/auth/tests/support/` (or an existing `*.test-support.ts`, e.g. `support/in-memory-repo.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

## Solution

Suggested split, following the spec's existing top-level `describe` blocks (the implementer may adjust it as long as the acceptance criteria hold):

| New file | Covers | Tests |
|---|---|---|
| `default-user.service.boot-sync.spec.ts` | `onApplicationBootstrap` (create, update, password change, email conflict, unique-constraint race, non-duplicate error, disabled) | 19 |
| `default-user.service.guards.spec.ts` | `isDefaultUser` and `assertNotDefaultUser` | 3 |
| `default-user.service.boot-warning.spec.ts` | the always-authenticated boot warning | 5 |
| `default-user.service.auto-login.spec.ts` | `autoLogin` (including one `it.each` over 3 disallowed IPs) | 8 |

Shared setup moves to a new `support/default-user-service-harness.ts`: the `PASSWORD` and `ENABLED_SETTINGS` fixtures, the `duplicateEntryError()` factory, the `TokenService` and logger doubles, `buildService(overrides)` and `seedUser(attrs)`. It builds on `support/in-memory-repo.ts`.

The existing `support/default-user-service-double.ts` is a stand-in **for** `DefaultUserService`, used by other services' specs. It is not a harness for testing the real service, so it is left unchanged and not merged with the new harness.

## Acceptance criteria

- No resulting spec or helper file is over 300 lines, and the original `default-user.service.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering the subject is the same before and after (35 today: 34 `it` plus 1 `it.each` running 3 cases, so 37 test cases). The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, the security-relevant assertions are neither dropped nor weakened: the password never appears in boot errors or log lines, the password is hashed with bcrypt, sessions are revoked on an admin password change, `409 DEFAULT_USER_MANAGED` is thrown for the default user, and `autoLogin` only issues a session from an allowed IP and never revokes anything.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/auth.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Context

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.
