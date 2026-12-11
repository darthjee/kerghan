# Issue: Split oauth-app.strategy.spec.ts (398 lines) and extract test support

## Description

`backend/src/integrations/tests/oauth-app.strategy.spec.ts` has **398 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per method, endpoint or scenario group, using the existing naming `<subject>.<concern>.spec.ts` / `<subject>.<concern>.e2e-spec.ts` / `<subject>.<concern>.db-spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `auth/tests/auth.controller.<area>.e2e-spec.ts`).
- **Extracting shared code** into `backend/src/integrations/tests/support/`: repeated setup (module/app builders, harnesses), factories/builders, fixtures and shared behaviors (reusable `it`/`describe` blocks).

Rules:

- Reuse an existing helper in `backend/src/integrations/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

### Context

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

`oauth-app.strategy.spec.ts` is 98 lines over the backend 300-line `max-lines` limit. About 100 of its lines are local setup (`build()`, `codePayload()`, `view()`, `rejection()` and constants), and part of it duplicates values already exported from `tests/support/` (`CLIENT_ID`, `ENABLED`, `CANARY_CLIENT_SECRET`, `CANARY_CODE`, `CANARY_VERIFIER`, `CANARY_FRAGMENT`, `rejection`).

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `oauth-app.strategy.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering the subject is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (credential masking/`secretHint`, CSRF, cookies, session/authorization flow, abuse guards, rate limits) are neither dropped nor weakened.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

### Scope

- In scope: `backend/src/integrations/tests/oauth-app.strategy.spec.ts` only.
- Out of scope: `pat.strategy.spec.ts` (391 lines), which is its own sibling issue #675. Do not pre-design a shared strategy harness for it. Under the module-local rule, a helper is shared between the two only if #675 actually needs it later.
- Backward compatibility: only test code changes. Production code and the public behavior of the strategy stay the same.

### Split

One file per method under test, using the `<subject>.<concern>.spec.ts` naming:

| File | Contents |
| --- | --- |
| `oauth-app.strategy.spec.ts` (kept, ≤ 300 lines) | The type and redirect-only checks, `isEnabled`, rejecting a pasted credential, masking (`gho_…` plus the last 4 characters), `parseSecretPayload`, `describeMetadata` |
| `oauth-app.strategy.validate.spec.ts` | `validate`: code exchange with the verifier, `bad_verification_code` → counted invalid credential, revoking non-`gho_` tokens, rethrowing unexpected failures, revocation failure, disabled → unavailable |
| `oauth-app.strategy.test-connection.spec.ts` | `test` (named after the `integrations.service.test-connection.spec.ts` precedent, to avoid the confusing `.test.spec.ts`) |
| `oauth-app.strategy.on-delete.spec.ts` | `onDelete`: revoking through `/applications/{client_id}/token`, undecryptable row, disabled → skip and log, a different `clientId` |

Chosen over a two-file split (calls GitHub / pure), which would leave `validate` + `test` + `onDelete` in one file close to the limit again.

### Test support

New helper `backend/src/integrations/tests/support/oauth-app-strategy-harness.ts` (≤ 300 lines), containing:

- `build(config?)`: the strategy over `FakeGithubClient`, a fake logger, `OauthAppRevocationService` and `OauthAppCodeExchangeService` (the current `build()`/`Built`).
- `codePayload()` and `view(metadata?)`.
- The strategy-specific constants `OTHER_CLIENT_ID` and `OTHER_TOKEN`.
- `useOauthAppStrategy(assign, current)`: a shared behavior modeled on `useOauthAppFlow` in `oauth-app-flow-harness.ts`. It registers the `beforeEach` (fresh enabled build) and the `afterEach` canary-log check (`CANARY_FRAGMENT` from `integrations-harness.ts`). Every split file uses it, so no file loses the "nothing logged contains a canary" assertion.

Reuse instead of redefining:

- `CLIENT_ID`, `CANARY_CLIENT_SECRET` and `ENABLED` come from `support/oauth-app-flow-harness.ts`. Its `ENABLED` has the same shape and callback URL as the spec's local one.
- `CANARY_CODE` and `CANARY_VERIFIER` come from `support/github-client-harness.ts` (same values).
- `CANARY_OAUTH_TOKEN`, `githubUserResponse` and `oauthExchangeResponse` still come from `support/fake-github-client.ts`.
- `rejection()` comes from `support/github-app-flow-helpers.ts`. Its return type is widened to a generic that defaults to today's type (`rejection<T extends Error = HttpException>`), so the 15 current callers do not change and this spec can capture non-HTTP errors (`TypeError`, `CredentialInvalidError`, …) without a cast. The spec's local copy is deleted.

The new harness is used only by the split strategy specs, so it does not need a docs entry. If it later gains a cross-spec use (e.g. #675), it gets documented in `docs/agents/modules/integrations.md`.

### Testing strategy

- Before splitting, record the baseline Jest `numTotalTests` for the `oauth-app.strategy` specs (they use `it.each`, so counting `it(` in the source is not enough) and put it in the first commit message, as #670 did. After the split, the total must match.
- Run lint, unit and db/e2e suites through `docker-compose`. Backend coverage must not drop. In particular, `github-app-flow-helpers.ts`'s other callers must still type-check after `rejection` is widened.

### Security-relevant assertions to preserve

- The `afterEach` check that nothing logged contains a canary (now via `useOauthAppStrategy`, in every split file).
- Masking as `gho_…` plus the last 4 characters.
- Revoking a newly exchanged token that does not start with `gho_`, and still throwing the validation error when that revocation fails.
- `onDelete` revoking only this token through `/applications/{client_id}/token`, and doing nothing for an undecryptable row or while disabled.
- `bad_verification_code` mapped to a counted invalid credential with no further GitHub call.

## Benefits

- Each strategy method is reviewed in a file of its own, well under the size limit.
- Shared constants and the canary-log check live in one place instead of being copied between specs.
- One more step toward closing Epic #653.
