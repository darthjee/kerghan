# Issue: Split admin.service.spec.ts (595 lines) and extract test support

## Description

`backend/src/auth/tests/admin.service.spec.ts` has **595 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by splitting it by concern and extracting shared setup into `backend/src/auth/tests/support/`.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

The spec holds every `AdminService` method in one file (`searchUsers`, `generateRecoveryLink`, `sendRecoveryEmail`, `editUser`, `approveUser`/`denyUser`, plus the default-user guard scenarios), all sharing one top-level `beforeEach` that builds six collaborator mocks and a `buildService(defaultUserService)` factory. Because that setup is inline, it cannot be split without first being extracted.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `admin.service.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks, counting `it.each` rows as the spec defines them) covering `AdminService` is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. Security-relevant ones are neither dropped nor weakened, in particular refresh-token revocation on password changes (and none otherwise or on conflict), the guarded pending-status write on approve, `CANNOT_DENY_SELF`, `DEFAULT_USER_MANAGED` (409 beats 422), and "no token minted / no email sent" on rejected recovery flows.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/auth.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

**Split by method / scenario group** (naming `<subject>.<concern>.spec.ts`, precedent `auth/tests/authorization-request.service.<method>.spec.ts`). Suggested layout, which the implementer may adjust to stay under 300 lines:

- `admin.service.search-users.spec.ts`: `searchUsers`
- `admin.service.recovery.spec.ts`: `generateRecoveryLink` and `sendRecoveryEmail`
- `admin.service.edit-user.spec.ts`: `editUser`
- `admin.service.approve-deny.spec.ts`: `approveUser` / `denyUser`, keeping the stateful `seed` repository and `expectUnprocessable` local unless another spec needs them
- `admin.service.default-user.spec.ts`: the "target is the default user (feature enabled)" and "feature is disabled" groups

**Extract shared setup** into `backend/src/auth/tests/support/admin-service-harness.ts` (300 lines or less). It builds the collaborator mocks (user repository, `AuthService`, `PasswordResetService`, `MailService`, `UserUpdateService`, `TokenService`) and the `AdminService`, taking an optional `DefaultUserServiceDouble` (default: `defaultUserServiceDouble()`).

Rules:

- Reuse existing helpers first: `support/default-user-service-double.ts` is already used. Use `repo-mock.test-support.ts` / `support/in-memory-repo.ts` only if they fit without changing them in ways that affect other specs. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local (`auth/tests/support/`). Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. `admin.service.ts` and other production code are not modified.

## Benefits

Smaller specs, each focused on one method, that are easier to read, review and extend, and a reusable harness for any future `AdminService` spec.
