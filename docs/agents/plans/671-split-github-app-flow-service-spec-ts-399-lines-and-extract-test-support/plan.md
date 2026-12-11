# Plan: Split github-app-flow.service.spec.ts (399 lines) and extract test support

Issue: [671-split-github-app-flow-service-spec-ts-399-lines-and-extract-test-support.md](../../issues/671-split-github-app-flow-service-spec-ts-399-lines-and-extract-test-support.md)

## Overview

Replace the 399-line `backend/src/integrations/tests/github-app-flow.service.spec.ts` with three spec files (`start`, `callback`, `callback-errors`), each 300 lines or less. The shared `INSTALL`, `failures(h)` and a new `useGithubAppFlow(assign, current)` hook move into `support/github-app-flow-helpers.ts`. Only test code and docs change; the work belongs to one agent.

See [backend.md](backend.md) for the full plan.
