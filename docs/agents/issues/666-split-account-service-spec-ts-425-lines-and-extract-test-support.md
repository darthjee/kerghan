# Issue: Split account.service.spec.ts (425 lines) and extract test support

## Description

`backend/src/auth/tests/account.service.spec.ts` has **425 lines** (32 `it` blocks, all under `updateAccount`), which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern** into three files named `<subject>.<concern>.spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `auth/tests/auth.controller.<area>.e2e-spec.ts`):
  - `account.service.update.spec.ts`: success paths. These cover username only, email only, newPassword only (hashing, session revocation and its ordering), all three at once, and self-exclusion when the values are unchanged.
  - `account.service.rejections.spec.ts`: rejection paths. These cover a wrong current password, a taken username or email, the lockout (423), an empty body (400) and a session with no matching user (401).
  - `account.service.default-user.spec.ts`: the default-user block (feature enabled) and the case where the feature is disabled.
- **Extracting the shared setup** into a new `backend/src/auth/tests/support/account-service-harness.ts`. This covers the user fixture, the repository, auth, abuse-guard and token-service mocks, and `buildService(defaultUserService)`. It reuses the existing `support/default-user-service-double.ts`.
- **Migrating `account.service.github-handle.spec.ts`** (237 lines) to the same harness, because its setup duplicates the one above almost line for line. Only its setup changes: its tests stay as they are.

Rules:

- Reuse an existing helper in `backend/src/auth/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

## Acceptance criteria

- No resulting spec or helper file is over 300 lines, and the original `account.service.spec.ts` is gone.
- The number of `it` blocks is the same before and after: 32 from `account.service.spec.ts` across the three new files, and the github-handle spec unchanged. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (session revocation, abuse-guard failure registration, the lockout and its 423 status, the default-user block) are neither dropped nor weakened.
- Backend coverage does not drop.
- The new harness is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/auth.md`, since two specs reuse it.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Context

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.
