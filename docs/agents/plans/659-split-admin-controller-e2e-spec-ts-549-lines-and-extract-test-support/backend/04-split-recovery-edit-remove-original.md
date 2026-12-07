# Split the recovery and edit specs and remove the original

Create two files with their own `useTestApp` + `useAdminCaller(ctx)`:

- `admin.controller.recovery.e2e-spec.ts`: the `recovery-link.json` and `send-recovery-email.json` blocks (the fresh link, the `sent` boolean, `X-Skip-Cache`, 404).
- `admin.controller.edit.e2e-spec.ts`: the `edit.json` block. It covers updating username, email and password, `X-Skip-Cache`, the status never changing, 404, 400 with no changes when no field is given, 400 rather than 500 for a short `newPassword`, and the `githubHandle` sub-block: the handle is stripped from a mixed body and never written, a body holding only the handle gets 400 with the unchanged admin message, and a stored handle is never exposed in edit or search responses.

Then delete `backend/src/auth/tests/admin.controller.e2e-spec.ts`. Leave `admin.controller.default-user.e2e-spec.ts` untouched.

## Files to Change
- `backend/src/auth/tests/admin.controller.recovery.e2e-spec.ts`: new.
- `backend/src/auth/tests/admin.controller.edit.e2e-spec.ts`: new.
- `backend/src/auth/tests/admin.controller.e2e-spec.ts`: deleted.
