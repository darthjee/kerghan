# Split the spec by concern

Move the tests, without changing their content, into the files below. Each file wraps its tests in `describe('AuthController (e2e)', () => { const ctx = useTestApp(); describe('<endpoint>', ...) })`, so test names stay identical. Inside the `describe`, replace `patchAccount(cookie, body)` with `patchAccountRequest(ctx.app, cookie, body)`, or keep a one-line local `const patchAccount = (...) => patchAccountRequest(ctx.app, ...)` if that reads better. Replace the two wrong-password loops with `await exhaustAccountAttempts(ctx.app, cookie)`, and keep the following 423/200 assertions where they are.

| File | Moves (current lines) |
| --- | --- |
| `auth.controller.account.e2e-spec.ts` (trimmed) | `describe('PATCH /auth/account.json')`: unauthenticated 401 (19–24), the `with the right current password` block (26–45), status unchanged (47–54), wrong current password (56–63), missing current password (65–73), empty current password (75–82), the `when the new username/email belongs to another user` block (202–232), and the 423 lockout test with its `15000` timeout (342–362) |
| `auth.controller.account-github-handle.e2e-spec.ts` | `describe('PATCH /auth/account.json') > describe('githubHandle')` (84–200), with every `it.each` table moved as is and the `15000` timeout on "succeeds while the user is locked out" kept. `ACCOUNT_MESSAGE` moves with it. |
| `auth.controller.account-sessions.e2e-spec.ts` | `describe('PATCH /auth/account.json') > describe('session revocation')` (234–340), together with its local `refreshTokenOf`/`isRevoked` helpers and the `createHash`, `refreshCookieFor`, `refreshTokenOf as refreshTokenFrom` and `loginAs` imports |
| `auth.controller.account-mine.e2e-spec.ts` | `describe('POST /auth/account/mine.json')` (364–401) |

Prune each file's imports down to what it uses. No assertion, `it` title or `it.each` row may change.

## Files to Change
- `backend/src/auth/tests/auth.controller.account.e2e-spec.ts`: trimmed to the basics, conflicts and lockout.
- `backend/src/auth/tests/auth.controller.account-github-handle.e2e-spec.ts`: new.
- `backend/src/auth/tests/auth.controller.account-sessions.e2e-spec.ts`: new.
- `backend/src/auth/tests/auth.controller.account-mine.e2e-spec.ts`: new.
