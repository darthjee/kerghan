# Split the spec by concern

Replace `default-user.service.spec.ts` with four specs. Each one builds its context through `createDefaultUserServiceHarness()` in `beforeEach`, and keeps the original `describe('DefaultUserService') > describe('<concern>')` nesting so test names stay recognizable. Move the `it` bodies over verbatim, changing only the identifiers that now come from the harness (for example `harness.userRepo` or destructured locals).

| New spec | Moves | `it` blocks |
|---|---|---|
| `default-user.service.boot-sync.spec.ts` | `describe('onApplicationBootstrap')`: user missing, user exists (incl. unchanged/changed password), email conflict, unique-constraint race, non-duplicate error, disabled | 19 |
| `default-user.service.guards.spec.ts` | `describe('isDefaultUser')` and `describe('assertNotDefaultUser')`, with its `beforeEach` that boots and captures `defaultId` | 3 |
| `default-user.service.boot-warning.spec.ts` | `describe('boot warning')`, with its local `allLogLines()` | 5 |
| `default-user.service.auto-login.spec.ts` | `describe('autoLogin')`, with its local `bootedService()` and the `it.each` over `['10.0.0.1', '', 'not-an-ip']` | 8 |

Delete the original `default-user.service.spec.ts`. The boot-sync spec is the largest, at about 240 lines. If it goes over 300, split the email-conflict and unique-constraint groups into `default-user.service.boot-sync-conflicts.spec.ts`.

## Files to Change
- `backend/src/auth/tests/default-user.service.spec.ts`: deleted.
- `backend/src/auth/tests/default-user.service.boot-sync.spec.ts`: new.
- `backend/src/auth/tests/default-user.service.guards.spec.ts`: new.
- `backend/src/auth/tests/default-user.service.boot-warning.spec.ts`: new.
- `backend/src/auth/tests/default-user.service.auto-login.spec.ts`: new.
