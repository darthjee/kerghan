# Issue: Unify the GitHub App and OAuth App flow-spec leak-check hooks

## Description

The integrations flow-service specs register a canary leak-check `afterEach` through two near-duplicate hooks:

- `useOauthAppFlow(assign, current)` in `backend/src/integrations/tests/support/oauth-app-flow-harness.ts` (from #668). After each test it asserts that no `CANARY_FRAGMENT` reached a logger call or a stored row's `metadata`.
- `useGithubAppFlow(assign, current)`, added to `backend/src/integrations/tests/support/github-app-flow-helpers.ts` by #671. It makes the same two checks, and also asserts that no canary reached a stored row's `secretHint` or a `github_app` state row.

Spun off from #671 (part of Epic #653). #671 is merged, so this is unblocked. Responsible agent: `backend`.

## Problem

The two hooks duplicate the same leak check, and the OAuth App flow specs check less than the GitHub App ones: they do not check a stored row's `secretHint` or the OAuth state rows. A credential leak into either place would go unnoticed in the OAuth App flow.

## Expected Behavior

One shared leak check runs after every OAuth App and GitHub App flow-service test. It asserts the full set (logs, `metadata`, `secretHint` and state rows) for both flows.

### Acceptance criteria

- One shared leak-check helper, `expectNoCanaryLeak` in `backend/src/integrations/tests/support/canary-leak-check.ts`, is used by both the `github-app-flow.service.*` and the `oauth-app-flow.service.*` specs.
- The OAuth App flow specs also assert that no canary reached a stored row's `secretHint` or an OAuth state row.
- No existing assertion is dropped or weakened, and the number of tests is unchanged.
- Only test code changes. If a newly added check fails, the leak goes into its own bug issue instead of being fixed here.
- `docs/agents/modules/integrations.md` describes the shared helper.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

- Add `backend/src/integrations/tests/support/canary-leak-check.ts` exporting `expectNoCanaryLeak(h)`. It asserts that `CANARY_FRAGMENT` appears in none of: any logger call (`inspect(..., { depth: 10 })`), any stored row's `metadata` or `secretHint`, and any state row (`h.states.rows`).
- `h` is a small structural type (`logger`, `repo.rows`, `states.rows`) that both `FlowHarness` and `GithubAppHarness` already satisfy, so neither harness changes shape.
- `useOauthAppFlow` and `useGithubAppFlow` keep their names, signatures and `beforeEach` builders. Their `afterEach` becomes a single call to `expectNoCanaryLeak(current())`. The five spec files that call them stay unchanged.

### Scope boundaries

- In scope: only the shared `afterEach` leak check, and the extra `secretHint` and state-row checks it brings to the OAuth App flow specs.
- Out of scope: merging the two `use*Flow` hooks into one generic `useFlow(build, assign, current)`. Their `beforeEach` builders differ, and that merge would save about three lines.
- Out of scope: leak checks for e2e specs and for harnesses a test builds locally without reassigning through `assign` (e.g. the `disabled` harness in `oauth-app-flow.service.callback.spec.ts`). Their current coverage stays as it is.

### Alternatives considered

- **Plain assertion function (chosen)**: simplest, typed, and easy to call from any future flow hook.
- **Shared hook factory**: rejected, see Scope boundaries.
- **Custom Jest matcher (`expect(h).toHaveNoCanaryLeak()`)**: rejected. It needs global matcher typings and setup-file wiring for a check that only three hooks use.

### Edge cases

- State rows store only the SHA-256 of the `state` secret (`secret_hash`), and unit specs never feed a canary into `state`. So the new state-row check should pass and is purely protective.
- `secretHint` is the masked tail of the credential. It cannot hold the 12-character `CANARY_FRAGMENT`, so the new check should pass.
- If either new check fails anyway, that is a real leak: open a separate bug issue for it and do not fix it here (per the acceptance criteria).

### Backward compatibility

Only test code changes. The hook names and signatures stay the same, so none of the call sites change.

### Testing strategy

- Run the backend lint, unit, e2e and db specs through `docker-compose`. The number of `it(` blocks across the five `*-flow.service.*` specs stays at 48.
- Before committing, sabotage the code once on purpose to confirm each new assertion can fail. For example, temporarily store `CANARY_FRAGMENT` in an OAuth state row's column, or log it, and check that the OAuth specs fail. Then revert the sabotage. Do not commit the sabotage or any meta-test.

### Performance & security considerations

- None at runtime: only test code changes.
- Security gain: the OAuth App flow now gets the same leak coverage the GitHub App flow already has.

## Benefits

- One place to extend when a new leak sink or flow type is added.
- The OAuth App flow gets the same leak coverage as the GitHub App flow, with no runtime change.
