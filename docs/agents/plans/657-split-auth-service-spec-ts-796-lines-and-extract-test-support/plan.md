# Plan: Split auth.service.spec.ts (796 lines) and extract test support

Issue: [657-split-auth-service-spec-ts-796-lines-and-extract-test-support.md](../../issues/657-split-auth-service-spec-ts-796-lines-and-extract-test-support.md)

## Overview
Split `backend/src/auth/tests/auth.service.spec.ts` (796 lines, 62 tests) into five per-method spec files of 300 lines or less. Move the shared setup into a new `auth/tests/support/auth-service-harness.ts`. Only test code and docs change.

See [backend.md](backend.md) for the full plan.
