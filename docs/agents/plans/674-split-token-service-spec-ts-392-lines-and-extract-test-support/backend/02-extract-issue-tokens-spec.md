# Extract the issueTokens session-minting spec

Create `backend/src/auth/tests/token.service.issue-tokens.spec.ts` with `describe('TokenService', () => describe('issueTokens', ...))`.

In `beforeEach`, call `buildTokenServiceHarness()` and create `service` with `harness.buildService()`. Use `tokenUser` in place of the old local `user`.

Move these 14 `it` blocks verbatim, keeping their order and titles:

- `prunes the user's expired refresh-token rows`
- `prunes before saving the new row`
- `resolves with the user and the freshly issued token pair`
- `exposes the persisted row's expiresAt as refreshTokenExpiresAt`
- `signs the access token with the user sub, sid, username and isAdmin claims`
- `signs the access token with isAdmin: true for an admin user`
- `persists the refresh token as its SHA-256 hash, never in plaintext`
- `stores keepSignedIn: false on the row when omitted`
- `stores keepSignedIn: true on the row for a persistent session`
- `mints a fresh session UUID and startedAt when no session is given`
- `mints a distinct session UUID for every new login`
- `signs a sid equal to the saved row's sessionUuid for a new session`
- `signs the carried session's sessionUuid as sid on rotation`
- `copies the given session identity onto the new row`

Change only the references: `refreshTokenRepository` becomes `harness.refreshTokenRepository` (or a local alias set in `beforeEach`), and `jwtService` becomes `harness.jwtService`. Leave the assertions as they are. Keep only the imports that are still used (for example `LessThan` from `typeorm`).

## Files to Change
- `backend/src/auth/tests/token.service.issue-tokens.spec.ts` — new spec with 14 tests.
