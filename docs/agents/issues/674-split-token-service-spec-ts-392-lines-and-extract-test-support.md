# Issue: Split token.service.spec.ts (392 lines) and extract test support

## Description

`backend/src/auth/tests/token.service.spec.ts` has **392 lines**, which makes it hard to read, review and maintain. Shrink it to files of **300 lines or less** (the backend ESLint `max-lines` limit for source files) by:

- **Splitting the spec by concern**: one file per method, endpoint or scenario group, using the existing naming `<subject>.<concern>.spec.ts` / `<subject>.<concern>.e2e-spec.ts` / `<subject>.<concern>.db-spec.ts` (precedents: `auth/tests/authorization-request.service.<method>.spec.ts`, `auth/tests/auth.controller.<area>.e2e-spec.ts`).
- **Extracting shared code** into `backend/src/auth/tests/support/`: repeated setup (module/app builders, harnesses), factories/builders, fixtures and shared behaviors (reusable `it`/`describe` blocks).

Rules:

- Reuse an existing helper in `backend/src/auth/tests/support/` (or an existing `*.test-support.ts`) before adding a new one. Sibling sub-issues of #653 may have added helpers already, so rebase on `main` first.
- Helpers stay module-local. Move one to `backend/src/core/tests/support/` only if this change actually needs it in two modules.
- New helpers go in `tests/support/<name>.ts` and must themselves stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. The production code under test is not modified.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

`backend/src/auth/tests/token.service.spec.ts` is 392 lines long, which is over the 300-line `max-lines` limit. About 250 of those lines are `issueTokens` alone, mixing session-minting behavior with TTL configuration and fallback cases. Setup (config double, service builder, logger mock and user fixture) lives as closures inside the top-level `describe`, so it cannot be shared across files.

## Expected Behavior

- No resulting spec or helper file is over 300 lines, and the original `token.service.spec.ts` is gone or at 300 lines or less.
- The number of tests (`it` blocks) covering the subject is the same before and after. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, security-relevant assertions (credential masking/`secretHint`, CSRF, cookies, session/authorization flow, abuse guards, rate limits) are neither dropped nor weakened.
- Backend coverage does not drop.
- If a new helper is meant for other specs to reuse, it is documented in `docs/agents/architecture/backend/testing.md` or `docs/agents/modules/auth.md`.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).

## Solution

### Split plan

Current layout of `token.service.spec.ts` (35 `it` blocks):

- `issueTokens`: lines 39–285 (24 tests). About 70 lines of core behavior (pruning, claims, hashing, session identity) and about 180 lines of TTL behavior (default and `keepSignedIn` TTLs, configured, non-numeric, zero or negative values, warn-once, no token material in logs).
- `hashToken`, `revokeToken`, `revokeUserTokens` and `findActiveToken`: about 100 lines (11 tests).

Target layout, all in `backend/src/auth/tests/`:

| File | Content | Tests |
| --- | --- | --- |
| `token.service.issue-tokens.spec.ts` | `issueTokens`: pruning and its order, the returned result and `refreshTokenExpiresAt`, access-token claims (including `isAdmin: true`), the SHA-256 hashed refresh token, `keepSignedIn` stored on the row, session UUID and `startedAt` minting, the `sid` and the session carried over on rotation | 14 |
| `token.service.issue-tokens-ttl.spec.ts` | `issueTokens` TTLs: the 3 default and `keepSignedIn` TTL cases and all the configured, fallback and warn-once cases, together with the local `expectTtl` helper and the `SEVEN_DAYS_MS` and `THIRTY_DAYS_MS` constants | 10 |
| `token.service.revocation-lookup.spec.ts` | `hashToken`, `revokeToken`, `revokeUserTokens` and `findActiveToken` | 11 |
| `support/token-service-harness.ts` | The shared setup (see below) | — |

`expectTtl` and the TTL constants are used only by the TTL spec, so they stay in that file and are not extracted. The `sha256` helper is used only by the `findActiveToken` cases, so it also stays local.

#### Harness: `tests/support/token-service-harness.ts`

The harness follows the `password-reset-service-harness.ts` and `default-user-service-harness.ts` pattern. It provides a `buildTokenServiceHarness()` factory that returns:

- `refreshTokenRepository`, built with the existing `repoMock<RefreshToken>()` from `repo-mock.test-support.ts`;
- `jwtService`, a `{ sign }` mock that returns `'signed-access-token'`;
- `logger`, a `{ debug, info, warn, error }` mock, written inline the same way the other harnesses do it;
- `buildService(configValues = {})`, which builds a new `TokenService` from the mocks above and a `{ get }` config double over `configValues` (this replaces `buildConfigService`).

It also exports the `tokenUser` fixture (`id: 7`, `username: 'darthjee'`, `isAdmin: false`).

The harness is used only by these three specs, so a JSDoc comment is enough. Nothing needs to be added to `testing.md` or `modules/auth.md`.

### Scope

In scope:

- The three new specs and the new harness file.
- Deleting `token.service.spec.ts`.

Out of scope:

- Any change to `token.service.ts`.
- `TokenServiceDouble` / `tokenServiceDouble()` in `auth-service-harness.ts`. That is a double of `TokenService` for *other* services' specs, and the new harness does not replace it or merge with it.
- A shared logger-double helper. The logger mock is written inline in about 23 places, so unifying it is a separate cleanup.
- Moving `repo-mock.test-support.ts` or any other existing helper, or moving anything to `core/tests/support/`. This change needs the harness in one module only.

### Alternatives considered

- **One file per method**, following the `authorization-request.service.<method>.spec.ts` precedent. Rejected: `hashToken` (about 15 lines) and `revokeToken` (about 10 lines) would become very small files that mostly repeat setup, and `issueTokens` alone would still be about 250 lines.
- **Two files** (`issueTokens` and everything else). Rejected: the `issueTokens` file would be about 260 lines, close enough to the limit that the next test added would push it over.
- **Three files** (chosen). The TTL and configuration cases are a separate concern from session minting, and each file ends up at about 180 lines or less.

### Edge cases

- **Warn-once state is per instance.** The TTL fallback warning fires once per `TokenService` instance. The harness must therefore be built in `beforeEach` with fresh mocks for every test, never as module-level singletons, and `buildService(config)` must always return a new instance. The warn-once tests keep building their own `subject` and do not reuse the default `service`.
- **`expectTtl` reads the last `save` call** of the harness's `refreshTokenRepository`. It must read from the same harness instance that built the subject.
- **Time-sensitive fixtures.** `findActiveToken`'s `activeRow.expiresAt` is computed when the `describe` block loads (`Date.now() + 60_000`). Keep that as it is; do not turn it into a value shared from the harness module.

### Backward compatibility

Only test code changes. The production code and the existing helpers stay as they are, and nothing imports `token.service.spec.ts`.

### Testing strategy

- Count the `it` blocks before and after: 35 in `token.service.spec.ts`, and 14 + 10 + 11 = 35 in the new files. No case is merged. The near-duplicate pair "7-day TTL by default" and "`keepSignedIn: false` 7-day TTL" is kept as two tests, because one covers the omitted argument and the other the explicit `false`.
- Run lint (`max-lines` included) and the backend unit specs through `docker-compose`.
- Coverage of `backend/src/auth/token.service.ts` stays the same.

### Security assertions to preserve verbatim

- The refresh token is persisted as its SHA-256 hash and never in plaintext (`tokenHash` differs from the raw token and equals `hashToken(raw)`).
- The `hashToken` known-answer test (`'abc'` → `ba7816bf…`).
- The TTL warning never contains the refresh or access token.
- The access-token claims (`sub`, `sid`, `username`, `isAdmin`) and the binding of `sid` to `sessionUuid`.
- `revokeToken` revokes a row only while it is still unrevoked. `revokeUserTokens` keeps the kept token by its hash, and an empty keep token counts as no keep token.
- `findActiveToken` returns `null` for an unknown, expired or revoked token without revoking anything, and does no lookup when no token is presented.

## Benefits

- Each spec file covers one concern (session minting, TTL configuration, revocation and lookup) and stays well under the 300-line limit, leaving room for new tests.
- The `TokenService` setup lives in a reusable harness that follows the same pattern as the other `auth` service harnesses.
- Test behavior and security coverage stay the same, so reviewers only need to verify that tests were moved, not changed.
