# Split the spec by describe block

Replace `integrations-github.contract.spec.ts` with these specs, moving each `describe` body verbatim and importing from `support/integrations-github-contract.ts` and the existing support files:

- `integrations-github.contract.repos.spec.ts`: the `IntegrationsGithubService ↔ FakeIntegrationsGithubService (fake fidelity)` describe (authenticated rows, unauthenticated rows, `integrationUnusable`). Keep `installNoNetworkGuard()` and the `beforeEach` harness build.
- `integrations-github.contract.issues.spec.ts`: the `issue operations ↔ FakeIntegrationsGithubService (fake fidelity)` describe, with its pat rows, the `with a github_app integration` group and the `requests` group.
  - If this file would go over 300 lines, move the `requests` group into `integrations-github.contract.issue-requests.spec.ts`. Give it an outer `describe('issue operations ↔ FakeIntegrationsGithubService (fake fidelity)')` (or `… requests`) with its own `installNoNetworkGuard()` and `beforeEach(() => { harness = buildGithubServiceHarness(); })`, so every test still runs with the no-network guard and a fresh harness.
- `integrations-github.contract.fake.spec.ts`: the `FakeIntegrationsGithubService` describe (5 tests). Its last test builds its own harness with `buildGithubServiceHarness()`. Keep that as it is.

Delete the original `integrations-github.contract.spec.ts`.

Keep every `expect`, including `fetchCalls()` length checks, URL/pathname/search checks, `If-None-Match`, the PATCH body, and the mint permission bodies. Do not merge or drop cases.

## Files to Change
- `backend/src/integrations/tests/integrations-github.contract.spec.ts` — removed.
- `backend/src/integrations/tests/integrations-github.contract.repos.spec.ts` — new.
- `backend/src/integrations/tests/integrations-github.contract.issues.spec.ts` — new.
- `backend/src/integrations/tests/integrations-github.contract.issue-requests.spec.ts` — new, only if needed for the 300-line limit.
- `backend/src/integrations/tests/integrations-github.contract.fake.spec.ts` — new.
