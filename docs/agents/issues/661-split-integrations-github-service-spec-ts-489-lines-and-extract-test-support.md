# Issue: Split integrations-github.service.spec.ts (489 lines) and extract test support

## Description
`backend/src/integrations/tests/integrations-github.service.spec.ts` has **489 lines**. This makes it hard to read, review and maintain. This issue brings it down to files of **300 lines or less**, which is the backend ESLint `max-lines` limit for source files.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem
The spec covers every concern of `IntegrationsGithubService` in one `describe` block, which has eight groups:

- integration identity
- `listUsableIntegrations`
- `listIntegrations`
- non-usable integrations
- requests
- status compare-and-set
- the credential canary sweep
- issue reads (`getIssue` and `probeIssues`)

File-local helpers (`minted()`, `stored()`, `USER`/`INTRUDER`, `ISSUE_REPO`, `ISSUE_NUMBER`, `CANARY_TITLE`/`CANARY_BODY`) live only in this file, so the groups cannot be moved out on their own.

## Expected Behavior
- No resulting spec or helper file is over 300 lines. The original `integrations-github.service.spec.ts` is either removed or at 300 lines or less.
- The subject has the same number of tests before and after (`it` blocks and `it.each` rows). The only allowed exception is a duplicated case merged into a shared behavior, and the PR must say so.
- Every assertion is kept. Security-relevant assertions are neither dropped nor weakened. Here that means the credential canary sweep (no credential, minted token, IV, private key or GitHub body leaves the service), safe-field-only logging, and the no-GitHub-call guarantees for missing, foreign or non-usable integrations.
- `installNoNetworkGuard()` stays installed in every resulting spec.
- Backend coverage does not drop.
- A new helper meant for reuse by other specs is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass. Run them through `docker-compose`, never on the host.

## Solution
- **Split the spec by concern**, following the `<subject>.<concern>.spec.ts` naming used by precedents such as `integrations.service.<concern>.spec.ts` and `authorization-request.service.<method>.spec.ts`. One possible split, which the plan may adjust:
  - `integrations-github.service.listing.spec.ts`: integration identity, `listUsableIntegrations`, `listIntegrations`, requests
  - `integrations-github.service.status.spec.ts`: non-usable integrations, status compare-and-set
  - `integrations-github.service.canary.spec.ts`: credential canary sweep
  - `integrations-github.service.issues.spec.ts`: issue reads
- **Move shared code into `backend/src/integrations/tests/support/`.** Reuse `support/integrations-github-harness.ts` (232 lines) and `support/github-builders.ts` first. If adding the file-local helpers and constants would push one of those files over 300 lines, put them in a new small `support/<name>.ts` instead.
- Rules:
  - Rebase on `main` first. Sibling sub-issues of #653 may already have added helpers.
  - Helpers stay module-local. Move a helper to `backend/src/core/tests/support/` only if this change needs it in two modules.
  - Existing root-level `*.test-support.ts` files are not moved.
  - Only test code changes. The production code under test is not modified.

## Benefits
- Each spec file is small and focused, which makes review and maintenance easier.
- The backend gets closer to enforcing `max-lines` on spec files.
