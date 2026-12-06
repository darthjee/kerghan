# Issue: Split auth.service.spec.ts (796 lines) and extract test support

## Description

`backend/src/auth/tests/auth.service.spec.ts` has **796 lines** and 62 tests, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files). Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

All of `AuthService` is covered by one spec file. One root `describe` holds the shared setup (seven test doubles, `buildService`, the `activeToken`/`activeSession` fixtures and the `stubExpiredRefreshToken`/`stubRevokedRefreshToken` helpers, about 88 lines) and eight method groups of very different sizes:

| Group | Lines (approx.) |
|---|---|
| `login` | 120 |
| `recover` | 9 |
| `register` | 120 |
| `assertAvailableForUpdate` | 28 |
| `refresh` | 210 |
| `logout` | 15 |
| `resetPassword` | 36 |
| `status` | 164 |

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `auth.service.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering `AuthService` stays at 62. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions are neither dropped nor weakened: password checks, denied/pending user handling, refresh-token rotation, replay detection and token-family revocation, logout/reset revocation, `status` and the automatic-login fallback.
- Backend coverage does not drop.
- `docs/agents/modules/auth.md` no longer points at `auth/tests/auth.service.spec.ts`; it lists the new spec files and the new harness. If the harness is meant for other specs to reuse, it is also documented in `docs/agents/architecture/backend/testing.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

**Split the spec by method**, following the existing `<subject>.<concern>.spec.ts` naming (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `auth/tests/auth.controller.<area>.e2e-spec.ts`). A suggested split, which the plan may adjust as long as every file stays at 300 lines or less:

- `auth.service.login.spec.ts`: `login`
- `auth.service.register.spec.ts`: `register` and `assertAvailableForUpdate`
- `auth.service.refresh.spec.ts`: `refresh`
- `auth.service.status.spec.ts`: `status`
- `auth.service.password.spec.ts`: `recover`, `resetPassword` and `logout` (the small groups)

**Extract the shared setup** into `backend/src/auth/tests/support/auth-service-harness.ts`. It holds the test doubles (repositories, `TokenService`, `EventEmitter2`, `PasswordResetService`, `DefaultUserService`, `UserApprovalConfig`), the service builder and the shared `activeToken`/`activeSession` fixtures. `stubExpiredRefreshToken`/`stubRevokedRefreshToken` are only used by `refresh`, so they go in the harness only if that keeps `auth.service.refresh.spec.ts` under the limit. Otherwise they stay local to that spec.

Rules:

- Reuse an existing helper in `backend/src/auth/tests/support/` or an existing `*.test-support.ts` (for example `repo-mock.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code and docs change. The production code under test (`auth.service.ts`) is not modified.

## Benefits

Each `AuthService` method gets a spec file that is small enough to review on its own, which brings the module closer to the 300-line limit Epic #653 targets.
