# Extract the AuthController unit harness

Create `backend/src/auth/tests/support/auth-controller-harness.ts` (300 lines or less, with JSDoc like the sibling harnesses). Move the shared setup out of `auth.controller.spec.ts` unchanged in behavior:

- `AuthServiceMock` type and `authServiceMock(user)`: `login` resolves `authResult(user)`, `logout` resolves `undefined`, and `register`, `refresh`, `status` are bare `jest.fn()`.
- `authResult(user)` with the `REFRESH_TTL_MS` (7 days) expiry: `accessToken: 'signed-access-token'`, `refreshToken: 'a-refresh-token'`.
- `requestWith(cookies = {}, { headers = {}, remoteAddress = '127.0.0.1' } = {})`.
- `defaultConfigService()` (returns the default value passed to `get`).
- `responseMock()` (`cookie`, `set`, `clearCookie` mocks).
- `useAuthControllerHarness()`: registers a `beforeEach` that creates the fixture `user` (`{ id: 1, username: 'darthjee', email: 'darthjee@example.com', isAdmin: false }`), a fresh `authService` and `res`. It returns getter-backed `user`, `authService`, `res` and `buildController({ configService?, accountService? })`, which builds `new AuthController(authService, configService ?? defaultConfigService(), accountService)` with the same casts as today.

Export the types the specs need, for example the response-mock type. Do not duplicate anything already exported by an existing support file.

## Files to Change
- `backend/src/auth/tests/support/auth-controller-harness.ts` — new: shared doubles, fixtures and the `useAuthControllerHarness()` builder.
