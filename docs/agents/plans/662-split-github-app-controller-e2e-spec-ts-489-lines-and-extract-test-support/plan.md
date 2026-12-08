# Plan: Split github-app.controller.e2e-spec.ts (489 lines) and extract test support

Issue: [662-split-github-app-controller-e2e-spec-ts-489-lines-and-extract-test-support.md](../../issues/662-split-github-app-controller-e2e-spec-ts-489-lines-and-extract-test-support.md)

## Overview
Split the 489-line GitHub App controller e2e spec into five concern-focused e2e specs of 300 lines or less, moving its file-local helpers and the per-test secret-leak `afterEach` into a new HTTP-level support module. Test-only change, owned by the `backend` agent.

See [backend.md](backend.md) for the full plan.
