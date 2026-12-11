# Extract the issueTokens TTL spec

Create `backend/src/auth/tests/token.service.issue-tokens-ttl.spec.ts` with `describe('TokenService', () => describe('issueTokens TTLs', ...))`.

Keep these local to this file; they are not moved to the harness, because only this spec uses them:

- `SEVEN_DAYS_MS` and `THIRTY_DAYS_MS`;
- the `expectTtl(subject, keepSignedIn, ttlMs)` helper. It must read the last `save` call from **the same harness** that built `subject`, so call `harness.refreshTokenRepository.save.mock.calls`.

In `beforeEach`, call `buildTokenServiceHarness()` and create the default `service` with `harness.buildService()`.

Move these 10 `it` blocks verbatim, keeping their nested `describe` groups and titles:

- `gives the refresh token a 7-day TTL by default`
- `gives a regular (keepSignedIn: false) refresh token a 7-day TTL`
- `gives a persistent (keepSignedIn: true) refresh token a 30-day TTL`
- `with configured TTLs`: `honors KERGHAN_REFRESH_TOKEN_TTL_MS for a regular session` and `honors KERGHAN_PERSISTENT_REFRESH_TOKEN_TTL_MS for a persistent session`
- `with non-numeric TTLs`: `falls back to the defaults without warning`
- `with a zero regular TTL`: `falls back to the default and warns exactly once across repeated mints`
- `with a negative persistent TTL`: `falls back to the default and warns exactly once across repeated mints` and `never logs token material in the warning`
- `with both TTLs non-positive`: `warns once per key`

Every warn-once case keeps building its own `subject` with `harness.buildService({...})`, and `logger` refers to `harness.logger`. The `never logs token material in the warning` assertions (on both the refresh token and the access token) must stay unchanged.

## Files to Change
- `backend/src/auth/tests/token.service.issue-tokens-ttl.spec.ts` — new spec with 10 tests.
