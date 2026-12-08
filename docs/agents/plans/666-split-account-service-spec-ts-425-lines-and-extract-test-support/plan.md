# Plan: Split account.service.spec.ts (425 lines) and extract test support

Issue: [666-split-account-service-spec-ts-425-lines-and-extract-test-support.md](../../issues/666-split-account-service-spec-ts-425-lines-and-extract-test-support.md)

## Overview
Extract the AccountService unit-spec setup into a new `backend/src/auth/tests/support/account-service-harness.ts`. Split `account.service.spec.ts` into three scenario specs (`update`, `rejections`, `default-user`) and migrate `account.service.github-handle.spec.ts` to the same harness. Only test code changes.

See [backend.md](backend.md) for the full plan.
