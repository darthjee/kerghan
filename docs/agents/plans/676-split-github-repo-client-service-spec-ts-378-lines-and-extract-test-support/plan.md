# Plan: Split github-repo-client.service.spec.ts (378 lines) and extract test support

Issue: [676-split-github-repo-client-service-spec-ts-378-lines-and-extract-test-support.md](../../issues/676-split-github-repo-client-service-spec-ts-378-lines-and-extract-test-support.md)

## Overview
Split the 378-line `backend/src/integrations/tests/github-repo-client.service.spec.ts` into one spec file per concern, each well under 300 lines, and move the setup they share into a small module-local harness under `tests/support/`. Only test code changes.

See [backend.md](backend.md) for the full plan.
