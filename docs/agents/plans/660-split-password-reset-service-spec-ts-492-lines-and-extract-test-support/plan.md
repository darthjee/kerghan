# Plan: Split password-reset.service.spec.ts (492 lines) and extract test support

Issue: [660-split-password-reset-service-spec-ts-492-lines-and-extract-test-support.md](../../issues/660-split-password-reset-service-spec-ts-492-lines-and-extract-test-support.md)

## Overview
Split `backend/src/auth/tests/password-reset.service.spec.ts` (492 lines, 38 `it` blocks) into four concern-based specs. Move its shared setup into a new `auth/tests/support/password-reset-service-harness.ts`. Only test code and docs change.

See [backend.md](backend.md) for the full plan.
