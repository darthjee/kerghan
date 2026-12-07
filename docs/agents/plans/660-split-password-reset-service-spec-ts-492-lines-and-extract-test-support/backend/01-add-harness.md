# Add the PasswordResetService harness

Create `backend/src/auth/tests/support/password-reset-service-harness.ts`, modelled on `support/auth-service-harness.ts`. It replaces the top-level `beforeEach` of `password-reset.service.spec.ts` (lines 17–48).

Exports (all with JSDoc):

- `interface PasswordResetServiceHarness` with mutable fields `userRepository: RepoMock<User>`, `passwordResetTokenRepository: RepoMock<PasswordResetToken>`, `eventEmitter: { emit: jest.Mock }`, `configService: { get: jest.Mock }`, `logger: { info; debug; warn; error: jest.Mock }`, `service: PasswordResetService`, and
  `buildService(overrides?: { tokenRepository?: unknown; defaultUserService?: DefaultUserServiceDouble }): PasswordResetService`.
  The rebuild hook covers both the "pruning against a token store" subject (an in-memory token repo) and the default-user `blocking` service (`defaultUserServiceDouble(7)`), so neither has to repeat the six-argument constructor.
- `createPasswordResetServiceHarness(): PasswordResetServiceHarness`. It builds fresh `repoMock`s, an emitter, a config double that returns `http://localhost:3000` for `FRONTEND_BASE_URL` and `defaultValue` otherwise, a logger double, and the service with `asDefaultUserService(defaultUserServiceDouble())`.
- Optional fixtures, only if they are used by more than one file: `passwordResetUser` (`{ id: 1, username: 'darthjee', email: 'darthjee@example.com' }`, used by both `recover` and `issueToken`) and an `activePasswordResetToken(userId, overrides)` builder (used by `resetPassword`, default-user and feature-disabled).

Reuse `repoMock` from `../repo-mock.test-support.js` and `asDefaultUserService`/`defaultUserServiceDouble` from `./default-user-service-double.js`. Do not duplicate them. Keep the file at 300 lines or less (it should be about 100).

## Files to Change
- `backend/src/auth/tests/support/password-reset-service-harness.ts`: new shared harness.
