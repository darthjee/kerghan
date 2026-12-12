# Plan: Split mail.service.spec.ts (346 lines) and extract test support

Issue: [679-split-mail-service-spec-ts-346-lines-and-extract-test-support.md](../../issues/679-split-mail-service-spec-ts-346-lines-and-extract-test-support.md)

## Overview
Split `backend/src/mail/tests/mail.service.spec.ts` (346 lines) into three concern-focused specs, and move its shared fixtures and mock harness to `backend/src/mail/tests/support/mail-service-harness.ts`. Only test code changes.

See [backend.md](backend.md) for the full plan.
