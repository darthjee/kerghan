# Backend Plan: Split pat.strategy.spec.ts (391 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview

`backend/src/integrations/tests/pat.strategy.spec.ts` is 391 lines, over the 300-line `max-lines` limit. Split it by concern into three specs and move the shared setup into a module-local harness. Follow the precedent of `oauth-app.strategy.{,validate.,test-connection.,on-delete.}spec.ts` and `support/oauth-app-strategy-harness.ts`. Only test code changes.

## Context

Today the spec declares, at the top: the canary tokens (`CLASSIC`, `FINE`, `CANARY_FRAGMENT`), a local `FakeLogger` interface, `view()`, `thrown()`, `thrownSync()` and `expectNoCanary()`. It has one `describe('PatStrategy')` with a `beforeEach` that builds `PatStrategy` over a `FakeGithubClient` and a fake logger. It also has an `afterEach` that runs `expectNoCanary` (both `JSON.stringify` and `inspect` at depth 10) on the calls of each logger level: `warn`, `error`, `info` and `debug`.

Its blocks are:

- a top-level `it` ("is a credential-paste-only type")
- `parseCredential`, `parseSecretPayload`, `validate`, `expiry`, `test`, `describeMetadata`, `scope parsing`, `mask`, `onDelete`

Existing helpers to reuse:

- `support/integrations-harness.ts`: `CANARY_FRAGMENT`, `FakeLogger`, and `CANARY_CLASSIC` / `CANARY_FINE`. These two tokens have the same prefixes and last four characters as the local `CLASSIC` / `FINE`.
- `support/fake-github-client.ts`: `FakeGithubClient`, `githubUserResponse`.
- `support/oauth-app-strategy-harness.ts`: copy its shape (`buildStrategy` plus a `use…Strategy(assign, current)` hook). Do not import from it, because it is OAuth-specific.

## Implementation Steps

### Step 1: Add `support/pat-strategy-harness.ts`

Create `backend/src/integrations/tests/support/pat-strategy-harness.ts` (300 lines or less, JSDoc on every export like its siblings). It exports:

- **Tokens.** `CLASSIC`, `FINE` and `CANARY_FRAGMENT`. Re-export `CANARY_FRAGMENT` from `integrations-harness.ts`. For the tokens, either re-export `CANARY_CLASSIC` / `CANARY_FINE` under the PAT names, or keep today's literal values. If you swap them, the `mask` expectations `ghp_…a1b2` and `github_pat_…c3d4` must still hold.
- **`PatStrategyHarness` and `buildPatStrategy()`.** The harness interface is `{ strategy: PatStrategy; github: FakeGithubClient; logger: FakeLogger }`. `buildPatStrategy()` builds the strategy exactly like today's `beforeEach`. Reuse `FakeLogger` from `integrations-harness.ts` if its shape matches (`warn`/`error`/`info`/`debug` as `jest.Mock`); otherwise keep a local type.
- **`view(overrides?)`.** Today's `IntegrationView` builder, unchanged.
- **`thrown(promise)` and `thrownSync(fn)`.** Today's helpers, unchanged. Do not reuse `github-client-harness.ts`'s `thrown`: it is typed to `GithubClientError`.
- **`expectNoCanary(value)`.** Today's double check, both `JSON.stringify` and `inspect` at depth 10.
- **`usePatStrategy(assign, current)`.** It registers the `beforeEach` (assign a fresh `buildPatStrategy()`) and the `afterEach`, which runs `expectNoCanary` on each of `warn`, `error`, `info` and `debug`'s `mock.calls`. Keep the per-level double check: do not weaken it to the OAuth hook's single `inspect` of the flattened calls.

### Step 2: Split the spec into three files

Each file opens with `describe('PatStrategy', ...)`, declares a `let h: PatStrategyHarness`, and calls `usePatStrategy((x) => { h = x; }, () => h)`. That way every file keeps the canary `afterEach`. Move each block verbatim, only rewriting `strategy` / `github` / `logger` to `h.strategy` etc., or destructuring them locally.

- **`pat.strategy.spec.ts`** (rewritten in place): the type/flows `it`, `parseCredential`, `parseSecretPayload`, `describeMetadata`, `scope parsing`, `mask`, `onDelete`.
- **`pat.strategy.validate.spec.ts`** (new): `validate` and `expiry`. Expiry is read through `validate`, so its local `expiresAtFor` helper moves along with it.
- **`pat.strategy.test-connection.spec.ts`** (new): `test`.

Drop the imports each file no longer needs, so ESLint's unused-import rules pass.

## Files to Change

- `backend/src/integrations/tests/support/pat-strategy-harness.ts`: new shared harness (Step 1).
- `backend/src/integrations/tests/pat.strategy.spec.ts`: reduced to the pure-method blocks (Step 2).
- `backend/src/integrations/tests/pat.strategy.validate.spec.ts`: new, `validate` + `expiry` (Step 2).
- `backend/src/integrations/tests/pat.strategy.test-connection.spec.ts`: new, `test` (Step 2).

## CI Checks

- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`). Use whichever backend service `docker-compose.yml` defines for this.
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`).
- `backend`: `make db-tests` / `docker-compose run --rm kerghan_db_tests` (db specs, which are not touched, but the issue asks for a green run).

## Notes

- **Test count must match.** Before the change, run the old spec through docker-compose (for example `yarn test pat.strategy --verbose`, or `jest --listTests` / `--json`) and record the number of tests, counting every `it.each` row. After the change, check that `pat.strategy*.spec.ts` produce the same number. No cases are merged here, so the count should be identical.
- **Keep the security assertions.** Do not drop or weaken any of: the canary checks on logs (`afterEach`) and on errors (`expectNoCanary` calls inside tests), the `mask` length and no-canary checks, `CredentialInvalidError` / `GithubRateLimitedError` / `InsufficientPermissionsError` mapping, and `onDelete` making no GitHub call.
- **Run everything through docker-compose, never on the host.**
- **Docs.** The harness is PAT-specific and not meant for wider reuse, so no docs update is required. If it ends up reused elsewhere, mention it in `docs/agents/modules/integrations.md`.
- **Line counts.** Rough sizes: about 150, 120 and 75 lines for the three specs, and about 110 for the harness. All are under 300.
