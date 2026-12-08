# Issue: Split github-app.controller.e2e-spec.ts (489 lines) and extract test support

## Description
`backend/src/integrations/tests/github-app.controller.e2e-spec.ts` has **489 lines**. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by splitting the spec by concern and extracting shared code into `backend/src/integrations/tests/support/`.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem
The spec mixes two top-level suites (GitHub App type enabled / disabled), six scenario groups and ~110 lines of file-local helpers (`post`, `resetGithub`, `startState`, `connect`, `expectNoSecrets`, `failuresOf` and the route/canary constants), which makes it hard to read, review and maintain.

The existing `support/github-app-flow-helpers.ts` has same-named `startState`/`connect`/`resetGithub`, but they drive the service-level `GithubAppHarness`, not the HTTP `IntegrationsTestContext`, so they cannot be reused as-is here.

## Expected Behavior
- No resulting spec or helper file is over 300 lines, and the original `github-app.controller.e2e-spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` / `it.each` blocks) covering the controller is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (credential masking/`secretHint`, no canary/JWT/private-key material in bodies, headers, logs, stored rows or states, CSRF, cookies, session/authorization flow, forged-installation lockout, rate limits) are neither dropped nor weakened.
- The type-enabled suite's `afterEach` leak check (no `eyJ`/`PRIVATE KEY` in logged spy calls, no canary in stored metadata/`secretHint` or GitHub App states) still runs after **every** test of every split file that uses the enabled app.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution
Suggested split, using the `<subject>.<concern>.e2e-spec.ts` naming (precedent: `auth/tests/auth.controller.<area>.e2e-spec.ts`); the implementer may regroup as long as every file stays at 300 lines or less:

- `github-app.controller.happy-path.e2e-spec.ts` — the `happy path` group.
- `github-app.controller.validation.e2e-spec.ts` — the `validation` group.
- `github-app.controller.checks.e2e-spec.ts` — the `checks` group (ownership 404, pat target, cool-off/duplicate, forged installation and lockout, replayed/foreign state, parallel callbacks, rate limit).
- `github-app.controller.generic-routes.e2e-spec.ts` — `generic routes` plus `access, caching and CSRF`, if they fit together; otherwise one file each.
- `github-app.controller.disabled.e2e-spec.ts` — the `type disabled` suite, with its seeded-row `beforeEach`.

Shared code goes to `backend/src/integrations/tests/support/`:

- An HTTP-level GitHub App helper module (e.g. `support/github-app-e2e-helpers.ts`) holding the route constants, `CANARY_CODE`/`CANARY_STATE`/`INSTALL`, `post`, `resetGithub`, `startState`, `connect`, `expectNoSecrets` and `failuresOf`. Reuse `CANARY_CODE` from `github-app-flow-helpers.ts` rather than redefining it.
- A shared hook (e.g. `useGithubAppLeakChecks(ctx, spies)`) registering the enabled suite's `afterEach` leak check, called by every enabled-app file.
- A builder for the seeded `github_app` row used by the disabled suite, if another spec can use it; otherwise it stays in the disabled spec.

Rules:

- Reuse an existing helper in `backend/src/integrations/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified. Merging with the similar helpers in `oauth-app.controller.e2e-spec.ts` is out of scope.

## Benefits
Smaller, concern-focused specs that are easier to read and review, reusable HTTP-level GitHub App e2e helpers, and one more step toward Epic #653's goal of no backend file over 300 lines.
