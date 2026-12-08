# Split account.service.spec.ts into three scenario specs

Delete `backend/src/auth/tests/account.service.spec.ts`. Move its `describe('updateAccount')` sub-blocks verbatim (same `describe`/`it` titles and assertions) into three files that use the harness from step 01. Each file has a top-level `describe('AccountService')` and a nested `describe('updateAccount')`:

- `account.service.update.spec.ts` (success paths):
  - only the username
  - only the email
  - only the newPassword, including the hash, the revocation with and without a current refresh token, and the "revokes only after the new password is saved" ordering check
  - all three at once
  - username/email set to the user's own values (self-exclusion)
- `account.service.rejections.spec.ts` (rejection paths):
  - wrong current password (400, `registerFailure`, no revocation)
  - username already taken (409)
  - email already taken (409)
  - caller locked out (423 `LockedException`, status 423, no failure registered, nothing saved)
  - no field provided (400 before the user is loaded)
  - session with no matching user (401)
- `account.service.default-user.spec.ts`:
  - "when the caller is the default user (feature enabled)", including the `it.each` over username/email/newPassword, its `beforeEach` that rebuilds the service with `defaultUserServiceDouble(1)`, and every 409/400/editable-other-user case
  - "when the feature is disabled"

Each file imports only what it uses (exception classes, `LockedException`, `HttpException`, `User`, the default-user double helpers). Every file must stay at 300 lines or less. Check with `wc -l`.

## Files to Change
- `backend/src/auth/tests/account.service.spec.ts`: deleted
- `backend/src/auth/tests/account.service.update.spec.ts`: new
- `backend/src/auth/tests/account.service.rejections.spec.ts`: new
- `backend/src/auth/tests/account.service.default-user.spec.ts`: new
