# Issue: Split password-reset.service.spec.ts (492 lines) and extract test support

## Description

`backend/src/auth/tests/password-reset.service.spec.ts` has **492 lines** and 38 `it` blocks, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by splitting the spec by concern and extracting shared setup into `backend/src/auth/tests/support/`.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

The single spec mixes four concerns, each with its own setup: `recover` (lines 50–174), `issueToken` including the in-memory pruning scenario (176–291), `resetPassword` (293–400), and the default-user behaviour of both methods plus the feature-disabled case (402–492). All of them share one `beforeEach` that builds the repo mocks, event emitter, config, logger and `PasswordResetService` (lines 17–48). That setup would be copied into every file if the spec were split as it is.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `password-reset.service.spec.ts` is gone or at 300 lines or less.
- The number of `it` blocks covering `PasswordResetService` stays at 38. The only exception is a duplicated case merged into a shared behaviour, which the PR must call out.
- Every assertion is kept. Security-relevant assertions are neither dropped nor weakened. These include: the plaintext token never being persisted, uniform invalid-token errors (unknown, used/replay, expired, denied user), denied or unknown emails resolving silently with no token or event, and default-user tokens being rejected with 409.
- Backend coverage does not drop.
- Only test code changes. The production code under test is not modified.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

Suggested split, using the existing `<subject>.<concern>.spec.ts` naming (precedents: `auth.service.<area>.spec.ts`, `admin.service.<area>.spec.ts`):

- `password-reset.service.recover.spec.ts`: the `recover` block.
- `password-reset.service.issue-token.spec.ts`: the `issueToken` block, including "pruning against a token store".
- `password-reset.service.reset-password.spec.ts`: the `resetPassword` block.
- `password-reset.service.default-user.spec.ts`: "when the default user is enabled" and "when the feature is disabled".

Shared code:

- Extract the shared `beforeEach` into a new `backend/src/auth/tests/support/password-reset-service-harness.ts`. It should return the collaborator doubles (`userRepository`, `passwordResetTokenRepository`, `eventEmitter`, `configService`, `logger`) and the built service, following the shape of `support/auth-service-harness.ts`. It must also let a spec swap the `DefaultUserService` double and rebuild the service, for the default-user file.
- Reuse the existing helpers rather than duplicating them: `repo-mock.test-support.ts`, `support/default-user-service-double.ts` and `support/in-memory-repo.ts`.

Rules:

- Rebase on `main` first, because sibling sub-issues of #653 may have added helpers already. Reuse an existing helper before adding a new one.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- If the new harness is meant for other specs to reuse, document it in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/auth.md`.

## Benefits

- Each password-reset concern can be read and reviewed on its own, and the files fit the `max-lines` lint limit.
- The harness removes the setup that would otherwise be duplicated across four files.
