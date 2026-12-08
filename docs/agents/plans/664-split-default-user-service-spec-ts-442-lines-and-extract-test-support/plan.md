# Plan: Split default-user.service.spec.ts (442 lines) and extract test support

Issue: [664-split-default-user-service-spec-ts-442-lines-and-extract-test-support.md](../../issues/664-split-default-user-service-spec-ts-442-lines-and-extract-test-support.md)

## Overview
Split `backend/src/auth/tests/default-user.service.spec.ts` (442 lines) into four specs, one per concern, each of 300 lines or less. Move the shared fixtures and service builder into a new `auth/tests/support/default-user-service-harness.ts`. Only test code changes.

See [backend.md](backend.md) for the full plan.
