# Plan: Split integrations.service.create.spec.ts (392 lines) and extract test support

Issue: [673-split-integrations-service-create-spec-ts-392-lines-and-extract-test-support.md](../../issues/673-split-integrations-service-create-spec-ts-392-lines-and-extract-test-support.md)

## Overview
Split the 392-line `IntegrationsService` create/replace spec into three single-concern specs over a new shared `support/integrations-service-spec.ts` helper, then document the helper. Test code only.

See [backend.md](backend.md) for the full plan.
