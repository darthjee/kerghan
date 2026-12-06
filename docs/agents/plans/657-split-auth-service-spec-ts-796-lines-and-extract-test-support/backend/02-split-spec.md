# Split the spec by method

Move each method group, unchanged apart from reading doubles from the harness, into its own file under `backend/src/auth/tests/`:

| New file | Groups | Approx. size |
|---|---|---|
| `auth.service.login.spec.ts` | `login` | ~140 |
| `auth.service.register.spec.ts` | `register`, `assertAvailableForUpdate` | ~170 |
| `auth.service.refresh.spec.ts` | `refresh` (with its local `stubExpiredRefreshToken`/`stubRevokedRefreshToken`) | ~240 |
| `auth.service.status.spec.ts` | `status` | ~185 |
| `auth.service.password.spec.ts` | `recover`, `resetPassword`, `logout` | ~85 |

Each file:
- has a `describe('AuthService', ...)` root with the method `describe` inside, so test names in reports stay the same;
- builds a fresh harness in `beforeEach`;
- imports only what it uses.

Copy each `it` and its assertions verbatim: no renamed, merged or loosened expectations. This matters most for the security-relevant cases:
- password and denied/pending checks;
- rotation, replay detection and token-family revocation;
- concurrent revocation;
- logout and reset revocation;
- the `status` automatic-login rules.

Delete `backend/src/auth/tests/auth.service.spec.ts` once every group has moved. If any file ends up over 300 lines, adjust the split (for example, move `assertAvailableForUpdate` into its own file).

## Files to Change
- `backend/src/auth/tests/auth.service.login.spec.ts`: new.
- `backend/src/auth/tests/auth.service.register.spec.ts`: new.
- `backend/src/auth/tests/auth.service.refresh.spec.ts`: new.
- `backend/src/auth/tests/auth.service.status.spec.ts`: new.
- `backend/src/auth/tests/auth.service.password.spec.ts`: new.
- `backend/src/auth/tests/auth.service.spec.ts`: removed.
