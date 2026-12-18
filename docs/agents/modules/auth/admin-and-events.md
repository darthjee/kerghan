# Auth — Admin Authorization and Events

## Admin authorization

Routes (or whole controllers) requiring an admin account are annotated `@AdminOnly()`
(`core/admin-only.decorator.ts`), enforced by the global `AdminGuard` (`core/admin.guard.ts`),
registered as an `APP_GUARD` right after `JwtGuard`. `AdminGuard` never re-verifies the JWT — it
just reads `isAdmin` off `request.user`, which `JwtGuard` builds from the session's user row in
the database (not from the signed claim), so a demotion applies on the next request. Routes
without `@AdminOnly()` metadata are unaffected. An unauthenticated request already gets `401`
from `JwtGuard`; `@AdminOnly()` plus an authenticated non-admin gets `403` from `AdminGuard`.
`@AdminOnly()` and `@Public()` on the same route are contradictory — `@Public()` skips `JwtGuard`,
leaving `request.user` unset, which `AdminGuard` treats as forbidden.

`isAdmin` is exposed on the `user` object returned by `login`/`register`/`refresh`, and on
`/auth/status.json`'s response — see [Routes](routes.md#routes) — so the frontend can gate admin-only UI
(e.g. the user-lookup and recovery-link tool of `AdminController`) without decoding the `httpOnly`
access-token cookie itself.

**First admin**: there is no admin-provisioning endpoint. Promote an existing account with the
`make-admin` command, run by an operator on the host (never over HTTP):

- standalone: `kerghan make-admin <username>`;
- elsewhere: `yarn auth:make-admin <username>`, run from the backend container against the built
  code (`dist/auth/cli/make-admin.js`).

It takes exactly one argument, the username, verbatim (even when it starts with `-`; no options are
parsed), and prints one result line: on stdout on success, on stderr on failure. All logging goes
to stderr. Usernames are printed quoted (`JSON.stringify`) with the remaining control and
bidirectional formatting characters escaped, so a stored name cannot rewrite the terminal.

The rules live in `AdminPromotionService#promote` (`backend/src/auth/admin-promotion.service.ts`),
applied in this order:

1. The username is looked up with the column's collation (case- and accent-insensitive), and the
   **stored** username is the one printed. Not found: refused.
2. A `denied` user is refused, even when already an admin (`denied` is final).
3. An `approved` admin is reported as already an admin, with no write. This includes the default
   user when it is an admin.
4. The default user, which is not an admin, is refused (matched by id). While the default-user
   feature is on, its admin flag comes from `KERGHAN_DEFAULT_USER_ADMIN`, and boot sync would undo
   a promotion.
5. Otherwise one write sets `is_admin` and `status = 'approved'`, conditional on the status that
   was read. A `pending` user is approved and promoted in that write. If the status changed in
   between, nothing is written and the command fails. Sessions are left untouched.

| Exit code | Meaning |
|---|---|
| 0 | Promoted, or already an approved admin |
| 1 | Any other failure (database, configuration, concurrent change) |
| 2 | Usage: not exactly one non-empty argument |
| 3 | The default user, not an admin: set `KERGHAN_DEFAULT_USER_ADMIN=true` and restart |
| 4 | User not found |
| 5 | User is `denied` |

Success lines: `"bob" is now an admin`, `"bob" was pending: approved and made an admin`,
`"bob" is already an admin`.

**Why it does not boot `AppModule`:** the command runs next to the live server, and the full
application's boot hooks start the worker engine, enqueue pending issue syncs (GitHub writes) and
synchronize the default user. The command boots `MakeAdminModule`
(`backend/src/auth/cli/make-admin.module.ts`) instead: configuration, logging, the same database
connection options as `AppModule` (without connection retries, so a database that is down fails at
once) and the `User` repository. It adds no HTTP route, migration, event or environment variable.

Back up first: the command writes to `auth_users` directly.


## `user.registered` event

`AuthService#register` fires `user.registered` (via `EventEmitter2`) with a
`UserRegisteredEvent { userId, username, email }` payload on every successful registration — see
`events/user-registered.event.ts`. No listener consumes it yet; it exists so a future module
(e.g. a welcome-email or onboarding module) can react without `AuthService` knowing it exists,
per the modular pattern's event-driven communication rule.

## `user.deleted` event

`UserDeletedEvent { userId }` (`events/user-deleted.event.ts`, name `USER_DELETED` =
`user.deleted`) is the contract for deleting a user's data in other modules. The
[Repositories module](../repositories/data-model.md#user-deletion) listens and deletes the user's rows in its
five tables.

**Not built yet:** no user-deletion path exists today, so nothing emits the event. Whoever adds a
deletion path must emit it with `EventEmitter2#emitAsync` **after the user row's delete commits**,
and must retry it or run an orphan sweep, because a failed listener only logs and never blocks the
deletion (the same pattern as [`integration.deleted`](../integrations/github-service/add-and-deletion.md#deletion-hook)).

## `password-recovery.requested` event

`PasswordResetService#recover` fires `password-recovery.requested` (via `EventEmitter2`) with a
`PasswordRecoveryRequestedEvent { userId, token, resetUrl, email }` payload whenever a recovery
is requested for a known email — see `events/password-recovery-requested.event.ts`. It is
consumed in-module by `events/password-recovery-requested.listener.ts`, which renders the
`password-recovery` mail template and sends it through `MailService.sendEmailTemplate` (Mail
module, direct DI — `AuthModule` imports `MailModule`). Delivery is best-effort: the listener
swallows every send error (one `warn` line, `userId` only) and treats
a disabled-mail `{ status: 'skipped' }` as success, so a mail problem never affects the
already-responded `/auth/recover.json` request.


