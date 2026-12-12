# Issue: Split integrations.service.test-connection.spec.ts (305 lines) and extract test support

## Description

`backend/src/integrations/tests/integrations.service.test-connection.spec.ts` has **305 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per method, endpoint or scenario group, using the existing naming `<subject>.<concern>.spec.ts` / `<subject>.<concern>.e2e-spec.ts` / `<subject>.<concern>.db-spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `auth/tests/auth.controller.<area>.e2e-spec.ts`).
- **Extracting shared code** into `backend/src/integrations/tests/support/`: repeated setup (module/app builders, harnesses), factories/builders, fixtures and shared behaviors (reusable `it`/`describe` blocks).

Rules:

- Reuse an existing helper in `backend/src/integrations/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

Suggested split (a guide, not a mandate): the outcome/cooldown/concurrency/404 cases (lines 45–155) in one file, and the decryption and key-rotation cases (undecryptable rows, the `lazy re-encryption` block, current-key and unknown-key rows, lines 156–305) in another, e.g. `integrations.service.test-connection.outcomes.spec.ts` and `integrations.service.test-connection.keys.spec.ts`. Shared setup goes to `tests/support/`, reusing `integrations-service-spec.ts` / `integrations-harness.ts` where they fit.

## Acceptance criteria

- No resulting spec or helper file is over 300 lines, and the original `integrations.service.test-connection.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering the subject is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (credential masking/`secretHint`, CSRF, cookies, session/authorization flow, abuse guards, rate limits) are neither dropped nor weakened.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Context

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.
