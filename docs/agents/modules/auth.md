# Module — Auth

Kerghan's first backend module, and its only **always-on** module (imported directly into
`AppModule` — see `docs/agents/architecture/modular-pattern.md`'s classification). Owns
Kerghan's lightweight per-user login (username/password, independent of any GitHub handle — see
`docs/agents/product.md`). Ported from the pre-migration Express `Authenticator`/`Registrar`/
`UserSerializer` (`backend/lib/accounts/`, `backend/lib/serializers/`, now removed).


## Pages

| Page | Read when |
|---|---|
| [Routes, CSRF and Exports](auth/routes.md) | Looking up the compact route tables, admin tool routes, CSRF protection or what the module exports. |
| [Entities and JWT/refresh-token flow](auth/sessions.md) | Working on the `auth_` tables, sessions, token rotation or the session lookup. |
| [Device-authorization flow](auth/device-authorization.md) | Working on the device-authorization requests, status machine, poll token or abuse limits. |
| [Admin authorization and events](auth/admin-and-events.md) | Working on admin access rules or the `user.registered`, `user.deleted` and `password-recovery.requested` events. |
| [Default user](auth/default-user.md) | Working on the environment-configured default user and automatic login (pages: [configuration](auth/default-user/configuration.md), [edit blocking](auth/default-user/edit-blocking.md), [automatic login](auth/default-user/automatic-login.md), [security](auth/default-user/security.md)). |
| [GitHub handle](auth/github-handle.md) | Working on the optional GitHub handle and its account endpoints. |
| [User approval](auth/user-approval.md) | Working on pending/approved/denied statuses and admin review. |

## Testing

- `auth/tests/auth.service.<method>.spec.ts` — `AuthService` unit specs, mocked repositories,
  port of the old `Authenticator_spec.js`/`Registrar_spec.js` coverage plus the
  JWT/refresh/logout behavior, split by method:
  - `auth.service.login.spec.ts` — `login` (password checks, pending/denied users, session kind).
  - `auth.service.register.spec.ts` — `register` (approval on/off, taken username/email) and
    `assertAvailableForUpdate`.
  - `auth.service.refresh.spec.ts` — `refresh` (rotation, concurrent revocation, replay
    detection and token-family revocation, expiry), with its local revoked/expired token stubs.
  - `auth.service.status.spec.ts` — `status` and the automatic-login fallback.
  - `auth.service.password.spec.ts` — `recover`, `logout` and `resetPassword`.
- `auth/tests/support/auth-service-harness.ts` — the shared `AuthService` spec harness:
  `buildAuthServiceHarness()` returns fresh doubles (the user/refresh-token repository mocks from
  `repo-mock.test-support.ts`, `TokenService`, `EventEmitter2`, `PasswordResetService`,
  `DefaultUserService`), a `UserApprovalConfig(false)`, the built `service` and a `buildService()`
  to rebuild it after swapping a collaborator, plus the `activeToken`/`activeSession` fixtures.
- `auth/tests/auth.controller.e2e-spec.ts` — e2e specs via `supertest` against a real
  `INestApplication` with in-memory fake repositories (see `architecture/backend/testing.md`'s Testing
  section): login flow, refresh-token rotation (including replay/expiry rejection), logout, and
  the global `JwtGuard` (public routes, missing/invalid/valid access token) against two
  throwaway controllers defined in the spec itself.
- `auth/tests/admin.service.<concern>.spec.ts` — `AdminService` unit specs, mocked
  repositories, split by concern:
  - `admin.service.search-users.spec.ts` — `searchUsers` with/without a query and status filter.
  - `admin.service.recovery.spec.ts` — `generateRecoveryLink`/`sendRecoveryEmail`
    user-found/not-found paths, and the mail `sent`/`skipped`/throwing outcomes for
    `sendRecoveryEmail`.
  - `admin.service.edit-user.spec.ts` — `editUser` (availability checks, conflicts, and
    refresh-token revocation on password changes only).
  - `admin.service.approve-deny.spec.ts` — `approveUser`/`denyUser` (guarded pending-status
    write, concurrent deny, `CANNOT_DENY_SELF`, `DEFAULT_USER_MANAGED` over `422`), with its local
    stateful `seed()` repository and `expectUnprocessable()`.
  - `admin.service.default-user.spec.ts` — the default-user guard on `editUser`,
    `generateRecoveryLink` and `sendRecoveryEmail`, with the feature enabled and disabled.
- `auth/tests/support/admin-service-harness.ts` — the shared `AdminService` spec harness:
  `buildAdminServiceHarness()` returns fresh collaborator doubles (a `find`/`findOneBy`/`update`
  user repository, `AuthService`, `PasswordResetService`, `MailService`, `UserUpdateService`,
  `TokenService`), the built `service` (default-user feature disabled) and a
  `buildService(defaultUserService?)` that can be called again to rebuild `service` with a
  different `defaultUserServiceDouble(...)`.
- `auth/tests/account.service.<concern>.spec.ts` — `AccountService` unit specs, split by concern:
  - `account.service.update.spec.ts` — `updateAccount` success paths (username, email,
    newPassword with session revocation and its ordering, all three, self-exclusion).
  - `account.service.rejections.spec.ts` — `updateAccount` rejections (wrong current password,
    taken username/email, `423` lockout, empty body, unknown session user).
  - `account.service.default-user.spec.ts` — the default-user `409` block, feature enabled and
    disabled.
  - `account.service.github-handle.spec.ts` — the GitHub handle edits and `getAccount`.
- `auth/tests/support/account-service-harness.ts` — the shared `AccountService` spec harness
  (`useAccountServiceHarness()`); see `architecture/backend/testing.md`'s Unit specs entry.
- `auth/tests/password-reset.service.<concern>.spec.ts` — `PasswordResetService` unit specs,
  mocked repositories, split by concern:
  - `password-reset.service.recover.spec.ts` — `recover` (matching, pending, denied and unknown
    emails; the plaintext token is never persisted).
  - `password-reset.service.issue-token.spec.ts` — `issueToken`, including expired/used-row
    pruning against an in-memory token store.
  - `password-reset.service.reset-password.spec.ts` — `resetPassword` (active, denied/pending
    owner, and the uniform `Invalid or expired token` error for unknown, used and expired tokens).
  - `password-reset.service.default-user.spec.ts` — the default-user guard on `recover` and
    `resetPassword` (`409` for a valid default-user token), and the feature-disabled case.
- `auth/tests/support/password-reset-service-harness.ts` — the shared `PasswordResetService` spec
  harness: `createPasswordResetServiceHarness()` returns fresh doubles (the user/token repository
  mocks from `repo-mock.test-support.ts`, `EventEmitter2`, a `ConfigService` returning
  `http://localhost:3000` for `FRONTEND_BASE_URL`, a logger), the built `service` (default-user
  feature disabled) and a `buildService(overrides?)` that returns another service over the same
  doubles, swapping the token repository (`tokenRepository`, e.g. `createInMemoryRepo()`) and/or
  the `defaultUserService` double; it does not reassign `service`. It also exports the
  `passwordResetUser` fixture and the `activePasswordResetToken(userId, overrides?)` builder.
- `auth/tests/support/in-memory-repo.ts` — the single shared in-memory fake TypeORM repository
  (`createInMemoryRepo`/`matchesCondition`), re-exported by
  `auth/tests/auth.controller.e2e-test-support.ts` and
  `auth/tests/authorization-request.controller.e2e-test-support.ts`.
- `auth/tests/support/session-requests.ts` — shared e2e request builders for refresh, logoff and
  status (`refreshRequest`, `logoffRequest`, `statusRequest`) and the `expectSessionCookiesCleared`
  cookie-clearing assertion.
- `auth/tests/support/account-requests.ts` — shared e2e request builder for `PATCH
  /auth/account.json` (`patchAccountRequest`) and the lockout setup (`exhaustAccountAttempts`).
- `auth/tests/admin.controller.e2e-spec.ts` — e2e specs, built via the shared `buildTestApp({
  adminGuard: true, registerDefaultUser: false })` from `auth.controller.e2e-test-support.ts`,
  plus the global `JwtGuard`/`AdminGuard` pair registered as `APP_GUARD`s: unauthenticated (`401`)
  and authenticated-non-admin (`403`) rejection on every admin route, an admin caller's documented
  response shapes, `404` for an unknown user id, and `X-Skip-Cache: true` on every response.
- `core/tests/jwt.guard.spec.ts` (unit) and `auth/tests/auth.controller.session-gate.e2e-spec.ts`
  (e2e) — the session lookup: active session of `sub`, revoked/expired/unknown/foreign sessions,
  missing or malformed `sid` and `sub`, rotation, `request.user` from the DB (demotion, username
  change), immediate revocation after logoff and session revoke, and rule 3 (pending and denied
  users blocked, a pending session let through once approved).
- Default user and automatic login: see
  [Default user → Testing](auth/default-user.md#testing).
- User approval: see [User approval → Testing](auth/user-approval.md#testing).
