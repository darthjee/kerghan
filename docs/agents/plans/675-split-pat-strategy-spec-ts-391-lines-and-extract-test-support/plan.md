# Plan: Split pat.strategy.spec.ts (391 lines) and extract test support

Issue: [675-split-pat-strategy-spec-ts-391-lines-and-extract-test-support.md](../../issues/675-split-pat-strategy-spec-ts-391-lines-and-extract-test-support.md)

## Overview

Split `backend/src/integrations/tests/pat.strategy.spec.ts` (391 lines) into three specs by concern, plus a new `support/pat-strategy-harness.ts`, mirroring the OAuth App strategy split. Test-only change, owned by the `backend` agent.

See [backend.md](backend.md) for the full plan.
