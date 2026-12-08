# Plan: Split auth.controller.refresh-logout.e2e-spec.ts (404 lines) and extract test support

Issue: [669-split-auth-controller-refresh-logout-e2e-spec-ts-404-lines-and-extract-test-support.md](../../issues/669-split-auth-controller-refresh-logout-e2e-spec-ts-404-lines-and-extract-test-support.md)

## Overview
Split the 404-line refresh/logout/status e2e spec into four single-concern e2e specs and move its inline request helpers and cookie-clearing assertion into `auth/tests/support/`. Test-only change, owned by the `backend` agent.

See [backend.md](backend.md) for the full plan.
