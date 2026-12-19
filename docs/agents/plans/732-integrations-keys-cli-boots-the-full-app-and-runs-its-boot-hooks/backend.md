# Backend Plan: integrations-keys CLI boots the full app and runs its boot hooks

Main plan: [plan.md](plan.md)

## Overview
Replace `AppModule` in the `integrations-keys` CLI with a minimal module, following the pattern of `MakeAdminModule`, and share the common parts.

## Context
- The CLI boots `AppModule`, which starts the worker engine, enqueues issue syncs (GitHub writes) and synchronizes the default user.
- `IntegrationsKeyRotationService` needs only `IntegrationStoreService` (the `Integration` repository), `IntegrationsEncryptionService` (`INTEGRATIONS_KEY`) and `LoggerService` (global, from `LoggingModule`).
- The CLI is the only consumer of `IntegrationsKeyRotationService`.
- The stdout report, the exit codes (`0`, `1`, `2`) and the integrations key validation must not change.

## Steps

- [01 — Extract the shared CLI base module](backend/01-extract-cli-base-module.md)
- [02 — Share the integrations key provider](backend/02-share-integrations-key-provider.md)
- [03 — Boot the CLI from a minimal module](backend/03-boot-cli-from-minimal-module.md)
- [04 — Update the docs](backend/04-update-docs.md)

## CI Checks
- `backend/`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`)
- `backend/`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)

## Notes
- The entrypoint has no automated test (`integrations/cli/**` is excluded from coverage). Check it by hand in dev with `make integrations-keys-status` and `make integrations-keys-reencrypt`, with a pending issue-sync marker and the default user enabled: the report and exit code are right, the marker is untouched and `auth_users` is unchanged. If this cannot be run, say so in the PR.
- The change touches stored credentials tooling: have the read-only `security` agent review it.
- PR description: there are no new environment variables. State the two behaviour changes: unrelated invalid settings no longer stop the command, and an unreachable database fails it at once.
- `docs/agents` pages must not cite issue or PR numbers.
