# Backend Plan: Split token.service.spec.ts (392 lines) and extract test support

Main plan: [plan.md](plan.md)

## Overview

Split `backend/src/auth/tests/token.service.spec.ts` (392 lines, 35 `it` blocks) into three specs plus a harness:

| File | Content | Tests |
| --- | --- | --- |
| `tests/support/token-service-harness.ts` | `buildTokenServiceHarness()` and the `tokenUser` fixture | — |
| `tests/token.service.issue-tokens.spec.ts` | `issueTokens` session minting | 14 |
| `tests/token.service.issue-tokens-ttl.spec.ts` | `issueTokens` TTLs, configuration, fallback and warn-once | 10 |
| `tests/token.service.revocation-lookup.spec.ts` | `hashToken`, `revokeToken`, `revokeUserTokens` and `findActiveToken` | 11 |

The original spec is deleted. Tests move verbatim: same `describe` and `it` titles, same assertions. Only the setup references change, from the old closures to the harness.

## Context

- This is part of Epic #653: no backend file may be over the 300-line `max-lines` limit.
- The precedents for harnesses are `tests/support/password-reset-service-harness.ts` and `tests/support/default-user-service-harness.ts`. Both use a factory that returns the mocks plus a `buildService(overrides)` method that builds a new instance on every call.
- `tests/repo-mock.test-support.ts` (`repoMock`, `RepoMock`) is reused as it is.
- `TokenServiceDouble` / `tokenServiceDouble()` in `tests/support/auth-service-harness.ts` is a double of `TokenService` used by other services' specs. It is **not** touched and is not merged with the new harness.
- The TTL fallback warning fires once per `TokenService` instance. This is why the harness must be fresh for every test and why `buildService` must always return a new instance.

## Steps

- [01 — Add the TokenService harness](backend/01-add-token-service-harness.md)
- [02 — Extract the issueTokens session-minting spec](backend/02-extract-issue-tokens-spec.md)
- [03 — Extract the issueTokens TTL spec](backend/03-extract-issue-tokens-ttl-spec.md)
- [04 — Extract the revocation and lookup spec and delete the original](backend/04-extract-revocation-lookup-spec.md)

## CI Checks

- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`). `max-lines` must pass on every new file.
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`). Coverage of `src/auth/token.service.ts` must not drop.

## Notes

- **Count the tests before and after.** Run `grep -cE "^\s*it\(" backend/src/auth/tests/token.service.spec.ts` before the split; it must print 35. After the split, the three new specs must total 14 + 10 + 11 = 35. No case is merged. In particular, "7-day TTL by default" and "`keepSignedIn: false` 7-day TTL" stay as two tests.
- **Keep these security assertions word for word:**
  - the refresh token is persisted as its SHA-256 hash and never in plaintext;
  - the `hashToken` known-answer test for `'abc'`;
  - the TTL warning never contains the refresh or access token;
  - the access-token claims and the binding of `sid` to `sessionUuid`;
  - `revokeToken` updates a row only while it is unrevoked (`revokedAt: IsNull()`);
  - `revokeUserTokens` excludes the kept token by its hash, and an empty keep token counts as no keep token;
  - `findActiveToken` returns `null` without revoking anything and does no lookup when no token is presented.
- The harness is used only by these three specs, so a JSDoc comment is enough. No change is needed in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/auth.md`.
- `token.service.ts` must not change.
