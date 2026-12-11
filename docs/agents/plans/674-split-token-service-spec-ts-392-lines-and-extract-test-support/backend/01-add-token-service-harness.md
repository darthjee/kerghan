# Add the TokenService harness

Create `backend/src/auth/tests/support/token-service-harness.ts`, following the shape of `password-reset-service-harness.ts`. Export:

- A `TokenServiceHarness` type with these fields:
  - `refreshTokenRepository: RepoMock<RefreshToken>`, built with `repoMock<RefreshToken>()` from `../repo-mock.test-support.js`;
  - `jwtService: { sign: jest.Mock }`, where `sign` returns `'signed-access-token'`;
  - `logger: { debug: jest.Mock; info: jest.Mock; warn: jest.Mock; error: jest.Mock }`;
  - `buildService(configValues?: Record<string, unknown>): TokenService`, which builds a **new** `TokenService` from the harness's repository, `jwtService` and `logger`, and a `{ get: jest.fn((key) => configValues[key]) }` config double. This replaces the old `buildConfigService` function and the `buildService` closure.
- `buildTokenServiceHarness(): TokenServiceHarness`, a factory that creates new mocks on every call. Specs call it in `beforeEach`. Nothing may be kept at module level.
- The `tokenUser` fixture: `{ id: 7, username: 'darthjee', email: 'darthjee@example.com', isAdmin: false } as User`. It is never mutated (specs spread it, as the admin case does today), so a module-level constant is fine.

Add a JSDoc comment to every export, as the sibling harnesses do. The file must stay well under 300 lines (expect about 70).

## Files to Change
- `backend/src/auth/tests/support/token-service-harness.ts` — new file with the harness and the user fixture.
