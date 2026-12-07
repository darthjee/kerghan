# Split the approve/deny spec

Create `admin.controller.approve-deny.e2e-spec.ts` with its own `useTestApp` + `useAdminCaller(ctx)` and move these blocks verbatim:

- `POST /admin/users/:id/approve.json`: approval and the user item, `X-Skip-Cache`, the user's existing session passing the gate on its next request, and 404 for an unknown id.
- `POST /admin/users/:id/deny.json`: the `it.each` over pending/approved/denied, revoking every active refresh token with `admin_denied` while keeping earlier reasons, leaving other users' tokens untouched, 401 on the denied user's next request, 422 `CANNOT_DENY_SELF` with no change, and 404 for an unknown id.
- `other admin routes on a denied user`: the `it.each` over edit, recovery-link and send-recovery-email, which leave the status `denied`.

If the file exceeds 300 lines, split it into `admin.controller.approve.e2e-spec.ts` and `admin.controller.deny.e2e-spec.ts`, with "other admin routes on a denied user" going into the deny file.

## Files to Change
- `backend/src/auth/tests/admin.controller.approve-deny.e2e-spec.ts`: new. If it is too long, split it into `.approve.` and `.deny.` instead.
