# Backend Plan: Split auth.controller.refresh-logout.e2e-spec.ts (404 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
`backend/src/auth/tests/auth.controller.refresh-logout.e2e-spec.ts` (404 lines, 34 `it` blocks) is split into four `auth.controller.<area>.e2e-spec.ts` files, each at 300 lines or less. Its inline helpers (`refresh`, `logoff`, `status`, `expectSessionCookiesCleared`) move to a new support file. No production code changes.

## Context
The spec today has one top-level `describe('AuthController (e2e)')` using `useTestApp()` from `auth.controller.e2e-test-support.ts`, with these groups (approximate line ranges):

- `refresh token rotation` (36–123, 8 tests)
- `expired refresh-token pruning on mint` (125–179, 5 tests, local `expire` helper)
- `migration fallback (TODO(#324-migration))` (181–214, 3 tests)
- `logout` (216–233, 2 tests)
- `status check` (235–303, 9 tests)
- `by user status` (305–403, 7 tests in nested `refresh` / `status check` / `logout` blocks, local `setStatus` and `presentedRow` helpers)

Lines 14–34 define `refresh(token)`, `logoff(token?)`, `status(token?)` (closures over `ctx.app`) and `expectSessionCookiesCleared(response)`. `support/auth-requests.ts` (92 lines) already holds the cookie helpers (`findSetCookie`, `refreshCookieFor`, `refreshTokenOf`, `setCookieHeaders`, `registerUser`, `loginAs`) that take `app: INestApplication` as first argument.

## Implementation Steps

### Step 1 — Extract the shared session helpers
Create `backend/src/auth/tests/support/session-requests.ts` exporting, in the same style as `support/auth-requests.ts` (app passed explicitly, un-awaited `request.Test` returned, one comment per function):

- `refreshRequest(app: INestApplication, refreshToken: string): request.Test` — `POST /auth/refresh.json` with the `refresh_token` cookie.
- `logoffRequest(app: INestApplication, refreshToken?: string): request.Test` — `DELETE /auth/logoff.json`, cookie only when a token is given.
- `statusRequest(app: INestApplication, refreshToken?: string): request.Test` — `POST /auth/status.json`, cookie only when a token is given.
- `expectSessionCookiesCleared(response: request.Response): void` — the exact three `toMatch` assertions (`access_token` Path=/, `refresh_token` Path=/auth, `logged_in` Path=/), unchanged.

Names are a suggestion; keep them distinct from the existing `refreshCookie`/`refreshCookieFor`. Do not change the bodies of the requests or assertions. Each new spec may keep a one-line local wrapper (e.g. `const refresh = (t: string) => refreshRequest(ctx.app, t)`) so the `it` bodies stay verbatim. Group-local helpers (`expire`, `setStatus`, `presentedRow`) move with their group and are not extracted unless two new files need them.

### Step 2 — Split the spec into four files
Create, each with its own `describe('AuthController (e2e)')` + `const ctx = useTestApp()` and only the imports it uses:

- `auth.controller.refresh.e2e-spec.ts` — `refresh token rotation`, `expired refresh-token pruning on mint`, `migration fallback (TODO(#324-migration))` (16 tests).
- `auth.controller.logout.e2e-spec.ts` — `logout` (2 tests).
- `auth.controller.status.e2e-spec.ts` — `status check` (9 tests).
- `auth.controller.user-status.e2e-spec.ts` — `by user status` with its nested blocks and local helpers (7 tests).

Copy the `describe`/`it` titles and bodies verbatim (including the explanatory comment around line 106 about `beforeEach`). Delete `auth.controller.refresh-logout.e2e-spec.ts`. Verify the total is still 34 `it` blocks (e.g. `grep -c "^\s*it(" ` before/after) and that every file is at 300 lines or less (`wc -l`).

## Files to Change
- `backend/src/auth/tests/support/session-requests.ts` — new: shared refresh/logoff/status request builders and `expectSessionCookiesCleared`.
- `backend/src/auth/tests/auth.controller.refresh.e2e-spec.ts` — new.
- `backend/src/auth/tests/auth.controller.logout.e2e-spec.ts` — new.
- `backend/src/auth/tests/auth.controller.status.e2e-spec.ts` — new.
- `backend/src/auth/tests/auth.controller.user-status.e2e-spec.ts` — new.
- `backend/src/auth/tests/auth.controller.refresh-logout.e2e-spec.ts` — deleted.
- `docs/agents/modules/auth.md` — add one line next to the existing test-support mentions pointing at `tests/support/session-requests.ts` for refresh/logoff/status e2e requests and the cookie-clearing assertion (the helper is meant for reuse).

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint`, `docker-compose run --rm kerghan_tests yarn test` (unit + e2e), `docker-compose run --rm kerghan_tests yarn test:db`. Never run on the host.

## Notes
- Test code only; no file under `backend/src/auth/` outside `tests/` changes.
- Rebase on `main` first: sibling sub-issues of Epic #653 may have added helpers in `auth/tests/support/`; reuse them if equivalent.
- `auth.controller.session-gate.e2e-spec.ts` and `auth.controller.auto-login.e2e-spec.ts` have their own similar `refresh` / cookie-cleared code. Switching them to the new helper is out of scope; leave them unchanged.
- Security-relevant assertions (cookie clearing and paths, rotation/theft revocation, `admin_denied` revocation, `X-Skip-Cache`, `@Public()` reachability) must stay exactly as they are.
- `docs/agents` must not cite issue numbers; the existing `TODO(#324-migration)` test title is code, kept verbatim.
