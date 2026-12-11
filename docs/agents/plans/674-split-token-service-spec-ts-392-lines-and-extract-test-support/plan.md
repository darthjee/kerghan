# Plan: Split token.service.spec.ts (392 lines) and extract test support

Issue: [674-split-token-service-spec-ts-392-lines-and-extract-test-support.md](../../issues/674-split-token-service-spec-ts-392-lines-and-extract-test-support.md)

## Overview

Replace the 392-line `backend/src/auth/tests/token.service.spec.ts` with three specs split by concern (session minting, TTL configuration, revocation and lookup), each about 180 lines or less. Their shared setup moves to a new `backend/src/auth/tests/support/token-service-harness.ts`. Only test code changes, and the 35 tests and all their assertions are kept verbatim.

See [backend.md](backend.md) for the full plan.
