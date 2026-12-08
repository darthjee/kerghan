# Plan: Split oauth-app-flow.service.spec.ts (414 lines) and extract test support

Issue: [668-split-oauth-app-flow-service-spec-ts-414-lines-and-extract-test-support.md](../../issues/668-split-oauth-app-flow-service-spec-ts-414-lines-and-extract-test-support.md)

## Overview

A test-only refactor. The 414-line `oauth-app-flow.service.spec.ts` (22 tests) becomes two spec files, one per method (`start`, `callback`). They share a new module-local `support/oauth-app-flow-harness.ts` and reuse the existing GitHub App flow helpers.

See [backend.md](backend.md) for the full plan.
