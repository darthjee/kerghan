# Extract the admin e2e support helper

First record the baseline. Run the original spec through docker-compose with `--verbose` (for example `docker-compose run --rm kerghan_tests yarn test src/auth/tests/admin.controller.e2e-spec.ts --verbose`) and note the number of passing tests. Step 05 compares against it.

Then create `backend/src/auth/tests/support/admin-e2e.ts` (300 lines or less, with JSDoc on its exports), holding:

- `registerAndLogin(app, username, email): Promise<string>`: the inline helper from lines 10-14, built on `registerUser` + `loginCookie`.
- An admin-caller setup for the `when the caller is an admin` `beforeEach` (lines 98-107). It registers the `darthjee` target and the `obi-wan` admin, sets `isAdmin = true` on the admin row, logs the admin in, and exposes `adminCookie`, `targetUserId` and a `post(path, body = {})` that sends with the admin cookie. The suggested shape is `useAdminCaller(ctx)`, which registers its own `beforeEach` and returns a getter-backed object (for example `{ get adminCookie(), get targetUserId(), target(): User, post(path, body?) }`), in the same style as `useTestApp`'s `ctx`.
- Optionally, a `findUser(ctx, id)` / `target()` accessor for the repeated `ctx.userRepo.rows.find((row) => row.id === targetUserId)!`.

Keep the exact usernames, emails and the admin flagging, so every assertion keeps its meaning. Do not change `auth.controller.e2e-test-support.ts`.

## Files to Change
- `backend/src/auth/tests/support/admin-e2e.ts`: new module-local helper.
