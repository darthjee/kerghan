# Issue: Split github-client.service.spec.ts (473 lines) and extract test support

## Description

`backend/src/integrations/tests/github-client.service.spec.ts` has **473 lines**, over the backend ESLint `max-lines` limit of 300. It holds two top-level `describe` blocks and file-local helpers:

- `GithubClientService` (lines 81–428), with three method groups:
  - `getUser`: 15 tests (lines 94–283, about 190 lines)
  - `exchangeOauthCode`: 6 tests (lines 284–387)
  - `revokeOauthToken`: 2 tests (lines 388–427)
- `send redirect option` (lines 430–473): 3 tests
- File-local helpers (lines 1–79): canary constants (`CANARY`, `CANARY_OAUTH`, `CANARY_CODE`, `CANARY_CLIENT_SECRET`, `CANARY_VERIFIER`, `CLIENT_ID`, `REDIRECT_URI`), `exchangeRequest()`, `revokeRequest()`, `expectNoCanary()`, `reply()` and `thrown()`, plus a shared `beforeEach`/`afterEach` that builds the service and spies on `globalThis.fetch`.

That is 26 `it` blocks in total.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `github-client.service.spec.ts` is removed.
- The number of `it` blocks stays at **26**. The only exception is a duplicated case merged into a shared behavior, and the PR must call it out.
- Every assertion is kept. Security-relevant assertions are neither dropped nor weakened. Here that covers token and secret canaries (`expectNoCanary`), redirect refusal (the token only ever goes to `api.github.com`), sanitized errors without the token, headers or cause, body size caps, the `Secret` wrapping of the access token, dropping the OAuth error description, and revocation by HTTP Basic auth of the single token, never the grant.
- Backend coverage does not drop.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).
- Only test code changes. `github-client.service.ts` is not modified.

## Solution

Split by method, using the existing naming `<subject>.<concern>.spec.ts`:

| New file | Content |
| --- | --- |
| `tests/github-client.service.get-user.spec.ts` | the `getUser` group (15 tests) |
| `tests/github-client.service.oauth.spec.ts` | the `exchangeOauthCode` (6) and `revokeOauthToken` (2) groups |
| `tests/github-client.service.send.spec.ts` | the `send redirect option` group (3 tests) |

Move the shared helpers into a new `backend/src/integrations/tests/support/github-client-harness.ts`:

- the canary and OAuth constants, `exchangeRequest()`, `revokeRequest()`, `expectNoCanary()`, `reply()` and `thrown()`;
- optionally, a small setup helper that builds `GithubClientService` and the `fetch` spy, with restore in `afterEach`.

Rules:

- Reuse an existing helper before adding a new one. Rebase on `main` first, because sibling sub-issues of #653 may have added helpers. Keep `reply()` as its own helper: `support/github-raw.ts` `jsonResponse()` JSON-encodes its body, but these tests need raw text bodies (size cap, empty body, non-JSON).
- Helpers stay module-local, in `integrations/tests/support/`. Move one to `core/tests/support/` only if this change actually needs it in two modules.
- The new helper file must itself stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Document the helper in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/integrations.md` only if it is meant for other specs to reuse. A harness private to these three specs needs no doc entry.

## Benefits

- Each spec covers one concern and fits the 300-line lint limit.
- The canary and response helpers can be reused by other GitHub client specs.
