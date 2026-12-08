# Issue: Split oauth-app.controller.e2e-spec.ts (424 lines) and extract test support

## Description

`backend/src/integrations/tests/oauth-app.controller.e2e-spec.ts` has **424 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per endpoint or scenario group, using the existing naming `<subject>.<concern>.e2e-spec.ts` (precedents: `auth/tests/auth.controller.<area>.e2e-spec.ts` and, closest of all, the `integrations/tests/github-app.controller.<concern>.e2e-spec.ts` split done in #662).
- **Extracting shared code** into `backend/src/integrations/tests/support/`: the route constants, canaries, request helpers and shared behaviors.

Rules:

- Reuse an existing helper in `backend/src/integrations/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

## Solution

A suggested layout, mirroring the github-app split from #662 (the implementer may adjust it if a file would still be too long or too thin):

- `support/oauth-app-e2e.ts`: the shared code now at the top of the spec. It holds the `START`/`CALLBACK` routes, the `CANARY_CODE`, `CANARY_NEW_TOKEN`, `MISSING` and `CANARY_STATE` constants, the `start`, `callback`, `startState` and `connect` helpers, `expectNoCanary`, and a shared behavior for the enabled-type `afterEach` leak check on `metadata`/`secretHint` (the counterpart of `useGithubAppLeakChecks`). Every enabled-type file must register that leak check.
- The `type enabled` block, split by its existing `describe` groups:
  - `oauth-app.controller.happy-path.e2e-spec.ts`: happy path (5 tests).
  - `oauth-app.controller.validation.e2e-spec.ts`: start validation and checks.
  - `oauth-app.controller.state.e2e-spec.ts`: state replay, another user's state, parallel callbacks.
  - `oauth-app.controller.callback-errors.e2e-spec.ts`: callback error mapping and the rate limit.
  - `oauth-app.controller.generic-routes.e2e-spec.ts`: generic routes refuse `oauth_app` by paste.
  - `oauth-app.controller.checks.e2e-spec.ts`: access, caching and CSRF.
- `oauth-app.controller.disabled.e2e-spec.ts`: the `type disabled` block, with its seeded `oauth_app` row in `beforeEach` (that seed can become a support helper if it helps).

Small groups may be merged into one file if they share setup, as long as each file covers one clear concern.

## Acceptance criteria

- No resulting spec or helper file is over 300 lines, and the original `oauth-app.controller.e2e-spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks, `it.each` rows included) covering the subject is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, the security-relevant ones are neither dropped nor weakened: the canary/no-leak checks (including the `afterEach` check on `metadata`/`secretHint`), token revocation, state replay and cross-user state, the abuse-guard failure count, the rate limit, 401, CSRF (`Sec-Fetch-Site`) and the never-cached headers.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Context

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.
