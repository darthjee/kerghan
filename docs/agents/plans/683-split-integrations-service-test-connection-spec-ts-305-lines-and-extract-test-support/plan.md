# Plan: Split integrations.service.test-connection.spec.ts (305 lines) and extract test support

Issue: [683-split-integrations-service-test-connection-spec-ts-305-lines-and-extract-test-support.md](../../issues/683-split-integrations-service-test-connection-spec-ts-305-lines-and-extract-test-support.md)

## Overview
Split the 305-line `IntegrationsService` test-connection spec into two concern-scoped specs (outcomes and key handling) that share a small module-local setup helper in `tests/support/`. Only test code changes.

See [backend.md](backend.md) for the full plan.
