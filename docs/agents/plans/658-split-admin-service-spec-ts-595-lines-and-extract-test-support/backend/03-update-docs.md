# Update the auth docs
Point the docs that still name `admin.service.spec.ts` at the split files and the harness, in the same style as the `auth.service.<method>.spec.ts` / `support/auth-service-harness.ts` entries. Docs describe the current state, so they cite no issue or PR numbers.

- `docs/agents/modules/auth.md` (Testing section): replace the `auth/tests/admin.service.spec.ts` bullet with `auth/tests/admin.service.<concern>.spec.ts` (search-users, recovery, edit-user, approve-deny, default-user). Add a bullet for `auth/tests/support/admin-service-harness.ts` (`buildAdminServiceHarness()`, the shared collaborator doubles, and a `buildService(defaultUserService?)` that can be called again to rebuild with a different default-user double).
- `docs/agents/modules/auth/user-approval.md`: change the `auth/tests/admin.service.spec.ts` reference to `auth/tests/admin.service.approve-deny.spec.ts` (and `admin.service.search-users.spec.ts` for the search filter).
- Before finishing, run `grep -rn "admin.service.spec" docs backend/src`; it should find nothing.

## Files to Change
- `docs/agents/modules/auth.md`: Testing entries for the split specs and the new harness.
- `docs/agents/modules/auth/user-approval.md`: spec reference updated.
