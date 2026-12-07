# Plan: Split admin.service.spec.ts (595 lines) and extract test support

Issue: [658-split-admin-service-spec-ts-595-lines-and-extract-test-support.md](../../issues/658-split-admin-service-spec-ts-595-lines-and-extract-test-support.md)

## Overview
Test-only refactor. Move the shared `AdminService` unit-spec setup into `backend/src/auth/tests/support/admin-service-harness.ts`, split `admin.service.spec.ts` into five `admin.service.<concern>.spec.ts` files built on that harness, and point the auth docs at the new files.

See [backend.md](backend.md) for the full plan.
