# Plan: Split oauth-app.controller.e2e-spec.ts (424 lines) and extract test support

Issue: [667-split-oauth-app-controller-e2e-spec-ts-424-lines-and-extract-test-support.md](../../issues/667-split-oauth-app-controller-e2e-spec-ts-424-lines-and-extract-test-support.md)

## Overview
Split `backend/src/integrations/tests/oauth-app.controller.e2e-spec.ts` (424 lines) into seven
`oauth-app.controller.<concern>.e2e-spec.ts` files, one per existing `describe` group. Their shared
code moves into a new `support/oauth-app-e2e.ts`, the same way #662 split the github-app controller
spec. Only test code changes.

See [backend.md](backend.md) for the full plan.
