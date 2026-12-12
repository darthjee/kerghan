# Plan: Split http-exception.filter.spec.ts (319 lines) and extract test support

Issue: [682-split-http-exception-filter-spec-ts-319-lines-and-extract-test-support.md](../../issues/682-split-http-exception-filter-spec-ts-319-lines-and-extract-test-support.md)

## Overview
Move the inline harness of `backend/src/core/tests/http-exception.filter.spec.ts` into `core/tests/support/http-exception-filter-harness.ts`, then split the spec into three concern-scoped specs and delete the original. Test code only.

See [backend.md](backend.md) for the full plan.
