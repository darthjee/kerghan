# Plan: Split default-user.config.spec.ts (364 lines) and extract test support

Issue: [677-split-default-user-config-spec-ts-364-lines-and-extract-test-support.md](../../issues/677-split-default-user-config-spec-ts-364-lines-and-extract-test-support.md)

## Overview

A test-only refactor: split the 364-line `backend/src/auth/tests/default-user.config.spec.ts` into three concern-scoped specs, each 300 lines or less. The shared builders move to a new `tests/support/default-user-config.ts`.

See [backend.md](backend.md) for the full plan.
