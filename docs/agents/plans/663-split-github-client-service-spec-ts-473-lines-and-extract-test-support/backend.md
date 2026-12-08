# Backend Plan: Split github-client.service.spec.ts (473 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview
Split `backend/src/integrations/tests/github-client.service.spec.ts` (473 lines, 26 `it` blocks) into three specs of 300 lines or less, one per concern. Move the file's shared helpers into `backend/src/integrations/tests/support/github-client-harness.ts`. `github-client.service.ts` and all other production code stay unchanged.

## Context
The current file has:

- File-local helpers (lines 1–79):
  - canary constants `CANARY`, `CANARY_OAUTH`, `CANARY_CODE`, `CANARY_CLIENT_SECRET` and `CANARY_VERIFIER`, plus `CLIENT_ID` and `REDIRECT_URI`
  - `exchangeRequest()`, `revokeRequest()`, `expectNoCanary()` (uses `node:util` `inspect`), `reply()` and `thrown()`
- `describe('GithubClientService')` (lines 81–428):
  - shared `beforeEach`/`afterEach`: `new GithubClientService()`, `jest.spyOn(globalThis, 'fetch')` and `jest.restoreAllMocks()`
  - `getUser`: 15 tests
  - `exchangeOauthCode`: 6 tests
  - `revokeOauthToken`: 2 tests
- `describe('send redirect option')` (lines 430–473): 3 tests. It has its own fetch spy and uses `send`, `GithubClientService`, `GithubAppClientService`, `exchangeRequest()` and `revokeRequest()`.

Precedent: the split of `github-app.controller.e2e-spec.ts` into `github-app.controller.<concern>.e2e-spec.ts` over `tests/support/github-app-e2e.ts`.

## Steps

- [01 — Extract the GitHub client test harness](backend/01-extract-harness.md)
- [02 — Split the spec by method](backend/02-split-spec.md)
- [03 — Verify counts, lint and coverage](backend/03-verify.md)

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)
- `backend`: `docker-compose run --rm kerghan_tests yarn test` (CI job: `backend_tests`, coverage)

## Notes
- Before adding a helper, rebase on `main`. Sibling sub-issues of #653 may have added helpers in `integrations/tests/support/` already, so check there for one to reuse.
- Keep `reply()` as its own helper. `support/github-raw.ts` `jsonResponse()` JSON-encodes its body, but these tests need raw text bodies (size cap, empty body, non-JSON).
- Every security assertion must survive word for word:
  - `expectNoCanary` calls
  - redirect refusal
  - sanitized errors without the token, headers or cause
  - body size caps
  - `Secret` wrapping of the access token
  - dropping the OAuth error description
  - Basic-auth revocation of the single token, never the grant
- Document the harness in `docs/agents/modules/integrations.md` only if it is meant for reuse outside these three specs. A harness private to these specs needs no doc entry. `docs/agents` never cites issue or PR numbers.
