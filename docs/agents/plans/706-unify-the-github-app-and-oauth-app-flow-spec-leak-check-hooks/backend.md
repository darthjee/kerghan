# Backend Plan: Unify the GitHub App and OAuth App flow-spec leak-check hooks

Main plan: [plan.md](plan.md)

## Overview
Add `backend/src/integrations/tests/support/canary-leak-check.ts` with `expectNoCanaryLeak(h)`, then make the `afterEach` of both `useGithubAppFlow` and `useOauthAppFlow` a single call to it. Only test code and the module doc change.

## Context
- `useGithubAppFlow` (`tests/support/github-app-flow-helpers.ts`) asserts that no `CANARY_FRAGMENT` appears in: any logger call (`inspect(..., { depth: 10 })`), any stored row's `metadata` or `secretHint`, or any `h.states.rows`.
- `useOauthAppFlow` (`tests/support/oauth-app-flow-harness.ts`) asserts only the logger calls and `metadata`.
- Both harnesses (`GithubAppHarness`, `FlowHarness`) extend `IntegrationsHarness` (`logger: FakeLogger`, `repo: InMemoryIntegrationRepo` with `rows: Integration[]`) and add `states` with a `rows` array.
- Five specs use the hooks: `github-app-flow.service.{start,callback,callback-errors}.spec.ts` and `oauth-app-flow.service.{start,callback}.spec.ts`. Together they have 48 `it(` blocks.

## Implementation Steps

### Step 1 — Add the shared leak check
Create `tests/support/canary-leak-check.ts` exporting:

- `LeakCheckedHarness`, a structural type: `Pick<IntegrationsHarness, 'logger' | 'repo'> & { states: { rows: readonly unknown[] } }`. Both `FlowHarness` and `GithubAppHarness` must satisfy it without casts.
- `expectNoCanaryLeak(h: LeakCheckedHarness): void`. It makes the same three assertions `useGithubAppFlow` makes today, in the same form:
  - `inspect(Object.values(h.logger).flatMap((mock) => mock.mock.calls), { depth: 10 })` does not contain `CANARY_FRAGMENT`;
  - `JSON.stringify(h.repo.rows.map((row) => [row.metadata, row.secretHint]))` does not contain it;
  - `JSON.stringify(h.states.rows)` does not contain it.

Add JSDoc in the style of the surrounding support files. Import `CANARY_FRAGMENT` (and the `IntegrationsHarness` type) from `./integrations-harness.js`.

### Step 2 — Use it from both hooks and update the docs
- `github-app-flow-helpers.ts`: replace the body of `useGithubAppFlow`'s `afterEach` with `expectNoCanaryLeak(current())`. Remove the `inspect` import and the `CANARY_FRAGMENT` import if nothing else in the file uses them any more (`inspect` is still used at line ~47, so keep that one).
- `oauth-app-flow-harness.ts`: same change in `useOauthAppFlow`. Remove the now-unused `inspect` and `CANARY_FRAGMENT` imports. Update its JSDoc to list the full set (logger calls, `metadata`, `secretHint`, state rows).
- Leave the hook names and signatures, the `beforeEach` builders and all five spec files unchanged.
- `docs/agents/modules/integrations.md`: in the OAuth App and GitHub App flow-service paragraphs, say that both hooks run `expectNoCanaryLeak(h)` from `support/canary-leak-check.ts` after each test, and that it checks logger calls, a stored row's `metadata` and `secretHint`, and the flow's state rows. Say that every new flow hook must reuse it. Do not cite issue or PR numbers.

## Files to Change
- `backend/src/integrations/tests/support/canary-leak-check.ts` — new: `LeakCheckedHarness` and `expectNoCanaryLeak`.
- `backend/src/integrations/tests/support/github-app-flow-helpers.ts` — `afterEach` delegates to the helper.
- `backend/src/integrations/tests/support/oauth-app-flow-harness.ts` — `afterEach` delegates to the helper (gains the `secretHint` and state-row checks); JSDoc and imports updated.
- `docs/agents/modules/integrations.md` — describe the shared helper.

## CI Checks
- `backend/`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)
- `backend/`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`)
- `backend/`: `docker-compose run --rm kerghan_tests yarn test:db` (db specs)

## Notes
- **Sabotage check (do not commit)**: once Step 2 is in place, temporarily make the OAuth flow log `CANARY_FRAGMENT`, or store it in a state row's column. Confirm the `oauth-app-flow.service.*` specs fail, then revert. Repeat once for `secretHint` if practical.
- If a newly added check fails without any sabotage, that is a real leak. Do not fix it here: open a separate bug issue and stop.
- The number of tests must stay at 48 across the five flow-service specs, and no existing assertion may be weakened.
- `support/integrations-service-spec.ts` already has a stricter `expectNoCanary(value)` (both `inspect` and `JSON.stringify`). Leave it as is: merging it with the new helper is out of scope.
