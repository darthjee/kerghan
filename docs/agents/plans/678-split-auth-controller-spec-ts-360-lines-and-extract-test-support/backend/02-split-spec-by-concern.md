# Split the spec by concern

Replace `backend/src/auth/tests/auth.controller.spec.ts` with these unit specs. Each one calls `useAuthControllerHarness()` at the top of its `describe('AuthController', ...)` and keeps the original nested `describe`/`it` titles, bodies and assertions verbatim, apart from reading `authService`/`res`/`user` from the harness:

| New file | Moves | Tests |
|---|---|---|
| `auth.controller.login.spec.ts` | `access-token cookie maxAge` (both TTL cases) + `POST /auth/login.json` | 3 |
| `auth.controller.refresh.spec.ts` | `POST /auth/refresh.json`, including its `beforeEach` resolving `authResult(user)` | 6 |
| `auth.controller.logout.spec.ts` | `DELETE /auth/logoff.json` | 2 |
| `auth.controller.account.spec.ts` | `PATCH /auth/account.json` | 2 |
| `auth.controller.status.spec.ts` | `POST /auth/status.json`: active session, no session, pending user, cookie absent, auto-login (with its `beforeEach`) | 6 |
| `auth.controller.client-ip.spec.ts` | `POST /auth/status.json` → `client IP resolution` (2 `it` + the `it.each(['abc', '', '-1', '1.5'])`) | 6 |

Total: 25, the same as before. Delete the original `auth.controller.spec.ts`. Keep the explanatory comment about unit-level `ConfigService` coverage in `auth.controller.login.spec.ts`, where the `maxAge` cases now live.

The unit names (`*.spec.ts`) sit next to the existing `auth.controller.<area>.e2e-spec.ts` files of the same concern. This is intended: the suffix separates the tiers.

## Files to Change
- `backend/src/auth/tests/auth.controller.spec.ts` — delete.
- `backend/src/auth/tests/auth.controller.login.spec.ts` — new.
- `backend/src/auth/tests/auth.controller.refresh.spec.ts` — new.
- `backend/src/auth/tests/auth.controller.logout.spec.ts` — new.
- `backend/src/auth/tests/auth.controller.account.spec.ts` — new.
- `backend/src/auth/tests/auth.controller.status.spec.ts` — new.
- `backend/src/auth/tests/auth.controller.client-ip.spec.ts` — new.
