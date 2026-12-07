# Plan: Split admin.controller.e2e-spec.ts (549 lines) and extract test support

Issue: [659-split-admin-controller-e2e-spec-ts-549-lines-and-extract-test-support.md](../../issues/659-split-admin-controller-e2e-spec-ts-549-lines-and-extract-test-support.md)

## Overview
Split `backend/src/auth/tests/admin.controller.e2e-spec.ts` (549 lines) into five endpoint-group e2e specs of 300 lines or less, and extract the shared admin-caller setup into `backend/src/auth/tests/support/admin-e2e.ts`. Only test code changes.

See [backend.md](backend.md) for the full plan.
