# Plan: integrations-keys CLI boots the full app and runs its boot hooks

Issue: [732-integrations-keys-cli-boots-the-full-app-and-runs-its-boot-hooks.md](../../issues/732-integrations-keys-cli-boots-the-full-app-and-runs-its-boot-hooks.md)

## Overview
Boot the `integrations-keys` CLI from a minimal `IntegrationsKeysModule` instead of `AppModule`, so it runs no boot hooks. The wiring it has in common with `make-admin` moves into a shared `CliBaseModule`, and the integrations key provider is shared with `IntegrationsModule`.

See [backend.md](backend.md) for the full plan.
