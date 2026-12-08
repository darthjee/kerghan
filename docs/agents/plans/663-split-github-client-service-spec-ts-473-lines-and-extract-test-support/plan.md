# Plan: Split github-client.service.spec.ts (473 lines) and extract test support

Issue: [663-split-github-client-service-spec-ts-473-lines-and-extract-test-support.md](../../issues/663-split-github-client-service-spec-ts-473-lines-and-extract-test-support.md)

## Overview
Replace the 473-line `backend/src/integrations/tests/github-client.service.spec.ts` with three method-scoped specs (`get-user`, `oauth`, `send`). Move its file-local helpers into a new `tests/support/github-client-harness.ts`. Only test code changes, and the test count stays at 26.

See [backend.md](backend.md) for the full plan.
