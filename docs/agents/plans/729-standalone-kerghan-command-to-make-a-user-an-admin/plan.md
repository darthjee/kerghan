# Plan: Standalone: kerghan command to make a user an admin

Issue: [729-standalone-kerghan-command-to-make-a-user-an-admin.md](../../issues/729-standalone-kerghan-command-to-make-a-user-an-admin.md)

## Overview

Add an Auth service holding the promotion rules, exposed by a small backend CLI that boots a minimal Nest module (never `AppModule`). The standalone client gets `kerghan make-admin <username>`, which runs that CLI inside the `kerghan` container and turns its exit code into a message and a hint.

## Agents involved

- [backend](backend.md)
- [standalone](standalone.md)

Each agent also updates the docs listed in its own steps. The backend work comes first: the smoke test needs it.

## Shared contracts

- **Script path** (relative to the container's working directory, `/home/node/app`): `dist/auth/cli/make-admin.js`. Package script: `auth:make-admin` (`node dist/auth/cli/make-admin.js`).
- **Arguments:** exactly one, the username, taken verbatim (`process.argv[2]`), even when it starts with `-`. The CLI parses no options.
- **Output:** one result line on stdout on success; one error line on stderr on failure. All logging goes to stderr. Usernames are printed with `JSON.stringify` plus escaping of the remaining control and bidirectional formatting characters.
- **Success lines** (stored username):
  - `"bob" is now an admin`
  - `"bob" was pending: approved and made an admin`
  - `"bob" is already an admin`
- **Exit codes of the backend CLI:**

| Code | Meaning | Client hint |
|---|---|---|
| 0 | Promoted, or already an approved admin | none |
| 1 | Any other failure (database, configuration, concurrent change) | `kerghan diagnose` |
| 2 | Usage: not exactly one non-empty argument | none (the client validates first) |
| 3 | Default user, not an admin | `kerghan configure KERGHAN_DEFAULT_USER_ADMIN=true`, then `kerghan down && kerghan up` |
| 4 | User not found | none |
| 5 | User is `denied` | none |

- The client itself exits only with 0, 1 (any failure) or 2 (usage). Code 10 is reserved for the client's own "script file missing" check and is never used by the CLI.
