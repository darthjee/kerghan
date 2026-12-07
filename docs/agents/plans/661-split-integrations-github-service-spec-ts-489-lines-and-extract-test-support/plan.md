# Plan: Split integrations-github.service.spec.ts (489 lines) and extract test support

Issue: [661-split-integrations-github-service-spec-ts-489-lines-and-extract-test-support.md](../../issues/661-split-integrations-github-service-spec-ts-489-lines-and-extract-test-support.md)

## Overview
Split `backend/src/integrations/tests/integrations-github.service.spec.ts` (489 lines) into four `integrations-github.service.<concern>.spec.ts` files of 300 lines or less. The file-local fixtures move into a new small support file. Only test code and the docs that point at the old file change.

See [backend.md](backend.md) for the full plan.
