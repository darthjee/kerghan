# Split the access and search specs

Create two files, each starting with its own `describe('AdminController <area> (e2e)')` and `const ctx = useTestApp({ adminGuard: true, registerDefaultUser: false })`:

- `admin.controller.access.e2e-spec.ts`: move the `when the caller is unauthenticated` and `when the caller is authenticated but not an admin` blocks verbatim, using `registerAndLogin` from `support/admin-e2e.ts`. Keep every 401/403 case, the `expectErrorBody(..., FORBIDDEN, 'Admin access required')` checks, and the approve/deny "changing nothing" assertion (`target.status` stays `pending`).
- `admin.controller.search.e2e-spec.ts`: move the `POST /admin/users/search.json` block under a `when the caller is an admin` describe that uses `useAdminCaller(ctx)`. Keep the omitted-q, q filter, status filter, status + q AND, 400 `VALIDATION_FAILED` on an unknown status, the response shape (status and no secret fields), `currentUserId` and the `X-Skip-Cache` assertions.

## Files to Change
- `backend/src/auth/tests/admin.controller.access.e2e-spec.ts`: new.
- `backend/src/auth/tests/admin.controller.search.e2e-spec.ts`: new.
