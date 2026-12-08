# Issue: Split auth.controller.refresh-logout.e2e-spec.ts (404 lines) and extract test support

## Description

`backend/src/auth/tests/auth.controller.refresh-logout.e2e-spec.ts` has **404 lines**, above the backend ESLint `max-lines` limit of 300 for source files. This makes it hard to read, review and maintain. Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

The spec holds six groups of e2e tests behind one top-level `describe`: refresh token rotation, expired-token pruning on mint, migration fallback (TODO(#324-migration)), logout, status check, and a "by user status" block (refresh / status / logout for pending and denied users). It also defines request helpers (`refresh`, `logoff`, `status`) and an assertion (`expectSessionCookiesCleared`) inline, which other files cannot reuse.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `auth.controller.refresh-logout.e2e-spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering the subject is the same before and after (34 today). The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. Security-relevant assertions (cookies and cookie clearing, refresh-token rotation and theft detection, revocation reasons such as `admin_denied`, `X-Skip-Cache`, `@Public()` reachability, session/authorization flow) are neither dropped nor weakened.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/auth.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

Split the spec by concern, following the existing `auth.controller.<area>.e2e-spec.ts` naming. A suggested split (the implementer may adjust it as long as every file stays at 300 lines or less):

- `auth.controller.refresh.e2e-spec.ts`: refresh token rotation, expired refresh-token pruning on mint, and migration fallback.
- `auth.controller.logout.e2e-spec.ts`: logout.
- `auth.controller.status.e2e-spec.ts`: status check.
- `auth.controller.user-status.e2e-spec.ts`: the "by user status" block (refresh, status check and logout for pending and denied users).

Extract the shared code into `backend/src/auth/tests/support/`:

- The `refresh`, `logoff` and `status` request builders (taking the test app context), and `expectSessionCookiesCleared`. Extend the existing `support/auth-requests.ts` if it stays at 300 lines or less, otherwise add a new `support/<name>.ts`.
- Keep `useTestApp`/`loginAs` from `auth.controller.e2e-test-support.ts` as they are.

Rules:

- Reuse an existing helper in `backend/src/auth/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

## Benefits

Smaller, single-concern e2e specs that are easier to review and navigate, request helpers reusable by other auth e2e specs, and one more file under the `max-lines` limit for Epic #653.
