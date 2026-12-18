# Issue: Standalone: kerghan command to make a user an admin

## Description

Add `kerghan make-admin <username>` to the standalone client. It makes an existing user an admin on the running instance, through a new backend command that runs inside the `kerghan` container.

## Problem

There is no admin-provisioning endpoint or CLI. Promoting a user means running an `UPDATE` on `auth_users` by hand. The optional phpMyAdmin (#728) helps with data access in general, but this common task should need neither SQL nor a database UI.

## Expected Behavior

- `kerghan make-admin <username>` promotes the user on the running instance and confirms it.
- The change applies on the user's next request, with no new login: the session gate reads `isAdmin` from the database.
- A user who is already an approved admin is left unchanged, and the command succeeds.
- It fails with a clear error, changing nothing, when the instance is not running, the user does not exist, or the user cannot be promoted.

## Solution

### Rules

Checked in this order:

| User | Result | Exit code |
|---|---|---|
| Not found | Error | 1 |
| `denied` | Error: `denied` is final | 1 |
| Already an approved admin (the default user included) | Success, "already an admin", nothing written | 0 |
| The default user, not an admin | Error pointing to `KERGHAN_DEFAULT_USER_ADMIN` | 1 |
| `pending` | Success: approved and made an admin in one write, and the output says both | 0 |
| `approved` | Success: made an admin | 0 |

- **Pending users are approved too**, a deliberate exception to the documented rule that status changes only through approve and deny (update `user-approval.md`). A `pending` admin could not use the app. When user approval is required and no admin exists, nobody could approve the first one, so refusing would leave SQL as the only way out.
- **The default user is refused** because every boot resets its admin flag from the environment, so the promotion would be silently undone. The client's hint gives the working alternative: `kerghan configure KERGHAN_DEFAULT_USER_ADMIN=true`, then `kerghan down && kerghan up`.
- The write is conditional on the status that was read, as in `AdminService.approveUser`, so a concurrent deny is never overwritten.
- Sessions are left untouched.

### Backend command

- A CLI entry in the Auth module, with a package script such as `auth:make-admin`, following `backend/src/integrations/cli/integrations-keys.ts`: result on stdout, logs and errors on stderr, exit code 2 for a usage error. The rules live in an Auth service; the CLI file stays thin.
- **It must not boot `AppModule`.** Its boot hooks would, in a second process next to the running server, start the worker engine, enqueue every pending issue sync (real GitHub writes) and run the default user sync. The command uses a minimal module instead: config, database connection, the `User` repository, logging and the default user configuration.
- The default user is found by looking up the configured username in the database and comparing ids, not by comparing strings, because MySQL's collation ignores case and accents.

### Client command

- It runs the backend command with `vault_cmd compose exec -T kerghan ...`.
- The username is always a separate, quoted argument. It is never interpolated into SQL or into a shell command.
- Exactly one username is accepted. Usernames have no character restrictions, so `--` is supported for one that starts with `-`. An unknown option, or a missing, empty or extra argument, is a usage error (exit code 2).
- It does not load `~/.kerghan/config`, so a broken config never blocks it.

### Finding the user

By username only. Matching follows the database collation (case- and accent-insensitive), as login does; the unique index guarantees at most one match. The output shows the stored username, quoted and with control characters escaped, so the operator sees exactly who was promoted.

### Errors

- **Instance not running:** say so, with the hint to run `kerghan up`.
- **Image without the command** (an older `image-tag`, or a client updated without restarting the instance): detect the missing file and say that a newer image is needed, instead of showing a Node.js stack trace.
- **Backend container or database not ready:** a short error with the hint to run `kerghan diagnose`.
- Database errors print the message only, never the query parameters or the connection settings.

## Alternatives considered

- **SQL through the `mysql` container:** rejected. It needs escaping, duplicates the table's rules in bash, and cannot easily apply the default user and status rules.
- **An admin endpoint:** rejected. It needs an existing admin, so it does not solve the first-admin case, and it adds attack surface.
- **Booting the full `AppModule`,** as `integrations-keys` does: rejected because of the boot hooks above.
- **Refusing `pending` users:** rejected because of the first-admin case above.

## Security

- No new access: anyone who can run the command already controls Docker, and so the database. No HTTP surface is added.
- Promotions are not recorded in the container log, because the command runs in its own process. An audit trail is out of scope.

## Backward compatibility

Purely additive: no migration, setting or API change.

## Testing

- **Jest (backend):** every row of the rules table, the default user matched with different case, a concurrent deny, output escaping, exit codes, and that the command's module starts neither the workers, nor the issue sync, nor the default user sync.
- **Bats (client):** argument parsing (missing, empty, extra, `--`, usernames with spaces, quotes and `$()` passed through unchanged), not running, old image, backend failure, exit codes, a broken config, and completion sync.
- **Smoke test:** register a user, promote it, and check that its existing session is now an admin; an unknown user fails.

## Scope

**In scope:** the backend command, the client command, `kerghan help`, bash completion (the command name only, never usernames), tests, and the docs: "First admin" in `docs/agents/modules/auth/admin-and-events.md`, `docs/agents/modules/auth/user-approval.md`, `docs/agents/modules/auth/default-user/edit-blocking.md` (a new write path), `docs/agents/standalone.md` and its client pages, `docs/agents/standalone/phpmyadmin.md`, and the README.

The backend command is not specific to the standalone distribution, so the docs also give it as the first-admin method elsewhere, replacing the manual `UPDATE`.

**Out of scope:** removing the admin role, creating users, listing users or admins, an admin page or endpoint for roles, an audit log, and fixing the same boot side effects in the existing `integrations-keys` command (#732).

## Benefits

The owner of an instance can appoint an admin with one safe command, including the first one when user approval is required.
