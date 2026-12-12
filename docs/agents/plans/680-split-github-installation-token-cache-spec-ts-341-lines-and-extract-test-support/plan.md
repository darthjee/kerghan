# Plan: Split github-installation-token-cache.spec.ts (341 lines) and extract test support

Issue: [680-split-github-installation-token-cache-spec-ts-341-lines-and-extract-test-support.md](../../issues/680-split-github-installation-token-cache-spec-ts-341-lines-and-extract-test-support.md)

## Overview
A test-only refactor, owned by the `backend` agent. It splits `backend/src/integrations/tests/github-installation-token-cache.spec.ts` into five concern specs and moves its inline setup and helpers into one new `tests/support/` file. No production code changes.

See [backend.md](backend.md) for the full plan.
