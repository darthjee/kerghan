# Plan: Split issues-sync.service.db-spec.ts (821 lines) and extract test support

Issue: [656-split-issues-sync-service-db-spec-ts-821-lines-and-extract-test-support.md](../../issues/656-split-issues-sync-service-db-spec-ts-821-lines-and-extract-test-support.md)

## Overview
Test-only refactor: split the 821-line `IssuesSyncService` db-spec into concern-focused `issues-sync.service.<concern>.db-spec.ts` files of 300 lines or less, with the shared harness and helper closures moved into one new `issues/tests/support/` helper.

See [backend.md](backend.md) for the full plan.
