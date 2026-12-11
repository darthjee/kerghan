# Plan: Split oauth-app.strategy.spec.ts (398 lines) and extract test support

Issue: [672-split-oauth-app-strategy-spec-ts-398-lines-and-extract-test-support.md](../../issues/672-split-oauth-app-strategy-spec-ts-398-lines-and-extract-test-support.md)

## Overview
Split `backend/src/integrations/tests/oauth-app.strategy.spec.ts` (398 lines) into four specs, one per strategy method. The shared setup and the canary-log check move into a new `support/oauth-app-strategy-harness.ts`, and constants already exported from `tests/support/` are reused instead of redefined. Only test code changes.

See [backend.md](backend.md) for the full plan.
