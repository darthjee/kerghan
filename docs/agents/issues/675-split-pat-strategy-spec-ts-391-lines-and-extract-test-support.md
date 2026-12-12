# Issue: Split pat.strategy.spec.ts (391 lines) and extract test support

## Description

`backend/src/integrations/tests/pat.strategy.spec.ts` has **391 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per method, endpoint or scenario group, using the existing naming `<subject>.<concern>.spec.ts` (direct precedent: the OAuth App strategy split into `oauth-app.strategy.spec.ts`, `oauth-app.strategy.validate.spec.ts`, `oauth-app.strategy.test-connection.spec.ts` and `oauth-app.strategy.on-delete.spec.ts`, with `support/oauth-app-strategy-harness.ts`).
- **Extracting shared code** into `backend/src/integrations/tests/support/`: repeated setup (strategy builder, fake logger), builders (`view()`), fixtures (canary tokens) and shared behaviors.

Rules:

- Reuse an existing helper in `backend/src/integrations/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `pat.strategy.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks, including every `it.each` row) covering `PatStrategy` is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (credential masking/`secretHint`, the canary/no-token-in-logs and no-token-in-errors checks, rejected credentials and rate limits) are neither dropped nor weakened.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Solution

Suggested split. The planner may adjust it, as long as the acceptance criteria hold:

| File | Content (today's `describe` blocks) |
|---|---|
| `pat.strategy.spec.ts` | type/flows, `parseCredential`, `parseSecretPayload`, `describeMetadata`, scope parsing, `mask`, `onDelete` |
| `pat.strategy.validate.spec.ts` | `validate` and `expiry` (expiry is read through `validate`) |
| `pat.strategy.test-connection.spec.ts` | `test` |
| `support/pat-strategy-harness.ts` | the canary tokens, the `PatStrategy` + `FakeGithubClient` + fake-logger builder, `view()`, `thrown()` / `thrownSync()`, and a `usePatStrategy` hook that registers the `beforeEach` setup and the `afterEach` canary check on every logger level |

Notes:

- Reuse what `support/` already has: `CANARY_FRAGMENT` and `FakeLogger` from `integrations-harness.ts`, `FakeGithubClient` / `githubUserResponse` from `fake-github-client.ts`. Follow the shape of `oauth-app-strategy-harness.ts` (`buildStrategy` + `use…Strategy` hook).
- **Every split file must keep the `afterEach` check** that no logger call (`warn`, `error`, `info`, `debug`) contains the canary fragment. Putting it in the shared hook ensures that. Do not drop it from any file.
- The `mask` cases assert hints that depend on the token's prefix and last four characters (`ghp_…a1b2`, `github_pat_…c3d4`). If the local `CLASSIC` / `FINE` constants are replaced with `CANARY_CLASSIC` / `CANARY_FINE` from `integrations-harness.ts`, those expected hints must still match.
