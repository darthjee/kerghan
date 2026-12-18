# Add the promotion service

Add `AdminPromotionService` with one method, `promote(username)`, returning a discriminated result rather than throwing HTTP exceptions. It depends only on the `User` repository and `DefaultUserConfig`, not on `DefaultUserService`, whose boot hook writes to the database.

Rules, in this order:

1. Find the user with `findOneBy({ username })`, so the column's collation decides the match. None: `not_found`.
2. `denied`: refuse, even when the row is already an admin.
3. Already `isAdmin` and `approved`: `already_admin`, no write. This includes the default user.
4. Default user: refuse. When `DefaultUserConfig#isEnabled()`, look up the configured username with the same repository call and compare **ids**, never strings.
5. Otherwise run one `update({ id, status: <status read> }, { isAdmin: true, status: 'approved' })`. Return `promoted`, or `approved_and_promoted` when the status was `pending`.
6. If no row was affected, the status changed in between: return `conflict` and write nothing else. Never retry without the status condition.

Sessions are untouched, as in `AdminService.approveUser`. Every result that has a user carries the **stored** username.

Unit tests cover each rule, the order (denied admin, default user already an admin, pending user with `isAdmin` already true), the default user matched with a different case and accent (`useInsensitiveUsernameCollation`), the feature disabled, and the lost race. Add a small `*.db-spec.ts` for what a fake repository cannot prove: collation matching and the conditional update.

## Files to Change

- `backend/src/auth/admin-promotion.service.ts` — new service and result type
- `backend/src/auth/tests/admin-promotion.service.spec.ts` — new unit tests
- `backend/src/auth/tests/admin-promotion.service.db-spec.ts` — new DB-tier tests
