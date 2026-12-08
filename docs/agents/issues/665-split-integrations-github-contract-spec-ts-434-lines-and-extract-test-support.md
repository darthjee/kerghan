# Issue: Split integrations-github.contract.spec.ts (434 lines) and extract test support

## Description

`backend/src/integrations/tests/integrations-github.contract.spec.ts` has **434 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per scenario group, using the existing naming `<subject>.<concern>.spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `integrations/tests/integrations-github.service.<concern>.spec.ts`).
- **Extracting shared code** into `backend/src/integrations/tests/support/`: the contract constants, the row type, and the real-vs-fake call helpers.

The spec today holds three independent top-level `describe` blocks:

1. **Repository fake fidelity** (`IntegrationsGithubService ↔ FakeIntegrationsGithubService`), lines ~1–160: `AUTHENTICATED_ROWS`, `call()`, `fakeResult()`, and the authenticated, unauthenticated and `integrationUnusable` cases.
2. **Issue fake fidelity** (`issue operations ↔ FakeIntegrationsGithubService`), lines ~160–368: `ISSUE_ROWS`, `callIssue()`, `fakeIssueResult()`, the pat rows, the `github_app` rows (token mint and 401 handling), and the `requests` group (URLs, `If-None-Match`, PATCH diff, redirect/rename call counts, no call for unusable integrations).
3. **`FakeIntegrationsGithubService` self-tests**, lines ~370–434: the fake's scripting, hold and listing behavior, plus one check against the real service.

Rules:

- Reuse an existing helper in `backend/src/integrations/tests/support/` (e.g. `github-builders.ts`, `integrations-github-harness.ts`, `no-network-guard.ts`, `fake-integrations-github.service.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test, and the fake in `support/fake-integrations-github.service.ts`, are not modified.

## Solution

Proposed split. The planner decides the final shape, as long as the acceptance criteria hold:

- `integrations-github.contract.repos.spec.ts`: describe block 1.
- `integrations-github.contract.issues.spec.ts`: describe block 2's pat and `github_app` fidelity rows.
- `integrations-github.contract.issue-requests.spec.ts`: describe block 2's `requests` group, only if keeping it in the issues file would go over 300 lines.
- `integrations-github.contract.fake.spec.ts`: describe block 3 (the fake's own behavior).
- `support/integrations-github-contract.ts` (new): `USER`, `PAGE`, `REPO`, `ISSUE_REPO`, `NUMBER`, `CHANGES`, the operation lists, `MINT_PATH`, the `ContractRow` type, `AUTHENTICATED_ROWS`, `ISSUE_ROWS`, `IssueAnswer`/`IssueServices`, and `call()`/`fakeResult()`/`callIssue()`/`fakeIssueResult()`.

## Acceptance criteria

- No resulting spec or helper file is over 300 lines, and the original `integrations-github.contract.spec.ts` is gone or at 300 lines or less.
- The number of tests covering the subject is the same before and after. Count the **tests Jest actually runs**: each `it.each` row expands into its own test, so the 10 literal `it` blocks run as many more tests. The PR compares the before and after counts. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. This includes the `fetchCalls()` count assertions (no GitHub call for unusable integrations, a single call for moved/off-host redirects, exactly two calls for a rename) and the request-shape assertions (URL encoding, `If-None-Match`, the exact PATCH diff, the mint path).
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Context

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.
