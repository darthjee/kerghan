# Split the AdminService spec by concern
Replace `backend/src/auth/tests/admin.service.spec.ts` with five specs. Each one wraps its content in `describe('AdminService', ...)`, creates `ctx = buildAdminServiceHarness()` in a `beforeEach`, and reads collaborators through `ctx.` (`ctx.userRepository`, `ctx.service`, ...). Move each `describe`/`it` block over verbatim. Change only the variable references, and keep every assertion and every `it`/`it.each` title.

| New file | Content (current lines) | Approx. lines |
|---|---|---|
| `admin.service.search-users.spec.ts` | `searchUsers` (64-113) | ~60 |
| `admin.service.recovery.spec.ts` | `generateRecoveryLink` + `sendRecoveryEmail` (115-214) | ~115 |
| `admin.service.edit-user.spec.ts` | `editUser` (216-366) | ~165 |
| `admin.service.approve-deny.spec.ts` | `approve / deny` (368-496) with its local `seed()` / `expectUnprocessable()` | ~145 |
| `admin.service.default-user.spec.ts` | "target is the default user (feature enabled)" + "feature is disabled" (498-594) | ~115 |

Rules:
- Places that rebuild with a different default-user double (for example `service = buildService(defaultUserServiceDouble(7))`) become `ctx.buildService(defaultUserServiceDouble(7))`, then use `ctx.service`.
- Import only what each file uses (`ILike`, the Nest exceptions, `ErrorCodes`, `CANNOT_DENY_SELF_MESSAGE`, `USER_NOT_PENDING_MESSAGE`, `expectDefaultUserManaged`, `User`/`UserStatus`), so lint has no unused imports.
- Delete `admin.service.spec.ts`.
- Check: every new file is 300 lines or less (`wc -l`); the `it` count across `admin.service.*.spec.ts` equals the count before the split; lint and unit specs pass through `docker-compose`; coverage of `admin.service.ts` stays the same.

## Files to Change
- `backend/src/auth/tests/admin.service.spec.ts`: deleted.
- `backend/src/auth/tests/admin.service.search-users.spec.ts`: new.
- `backend/src/auth/tests/admin.service.recovery.spec.ts`: new.
- `backend/src/auth/tests/admin.service.edit-user.spec.ts`: new.
- `backend/src/auth/tests/admin.service.approve-deny.spec.ts`: new.
- `backend/src/auth/tests/admin.service.default-user.spec.ts`: new.
