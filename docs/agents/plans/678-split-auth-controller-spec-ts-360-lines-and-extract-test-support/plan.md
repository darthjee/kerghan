# Plan: Split auth.controller.spec.ts (360 lines) and extract test support

Issue: [678-split-auth-controller-spec-ts-360-lines-and-extract-test-support.md](../../issues/678-split-auth-controller-spec-ts-360-lines-and-extract-test-support.md)

## Overview
Split the 360-line unit spec `backend/src/auth/tests/auth.controller.spec.ts` into six `auth.controller.<concern>.spec.ts` files, and move its shared mocks and controller builder into a new `backend/src/auth/tests/support/auth-controller-harness.ts`. Only test code changes.

See [backend.md](backend.md) for the full plan.
