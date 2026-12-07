# Split the spec into four concern files

Delete `backend/src/auth/tests/password-reset.service.spec.ts` and move its blocks into the files below. Each file uses a top-level `describe('PasswordResetService', ...)` with a `beforeEach` that calls `createPasswordResetServiceHarness()` and destructures the doubles it needs. Copy test bodies and assertions word for word. Only change how the doubles and the service are reached.

- `password-reset.service.recover.spec.ts`: `describe('recover')` (12 tests: requested log; matching account ×4; pending ×1; denied ×2; unknown email ×4). About 140 lines.
- `password-reset.service.issue-token.spec.ts`: `describe('issueToken')` (5 tests), plus `describe('pruning against a token store')` (5 tests). The pruning `subject` comes from `harness.buildService({ tokenRepository: createInMemoryRepo<PasswordResetToken>() })`, and the local `seed` helper stays in this file. Keeps the `LessThan`/`Not`/`IsNull` imports. About 130 lines.
- `password-reset.service.reset-password.spec.ts`: `describe('resetPassword')` (9 tests: active ×3, denied user ×2, pending ×1, unknown ×1, used/replay ×1, expired ×1). Keeps the `bcrypt.compare` assertion. About 120 lines.
- `password-reset.service.default-user.spec.ts`: `describe('when the default user is enabled')` (`recover` ×2, `resetPassword` ×4, with `blocking = harness.buildService({ defaultUserService: defaultUserServiceDouble(7) })`), plus `describe('when the feature is disabled')` (×1, on the default `service`). Keeps `expectDefaultUserManaged`. About 100 lines.

Check the counts: 12 + 10 + 9 + 7 = 38 `it` blocks, the same as before. Do not merge any duplicated case unless the PR calls it out.

## Files to Change
- `backend/src/auth/tests/password-reset.service.spec.ts`: removed.
- `backend/src/auth/tests/password-reset.service.recover.spec.ts`: new.
- `backend/src/auth/tests/password-reset.service.issue-token.spec.ts`: new.
- `backend/src/auth/tests/password-reset.service.reset-password.spec.ts`: new.
- `backend/src/auth/tests/password-reset.service.default-user.spec.ts`: new.
