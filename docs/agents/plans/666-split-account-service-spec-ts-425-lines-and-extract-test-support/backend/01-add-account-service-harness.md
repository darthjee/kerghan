# Add the AccountService harness

Create `backend/src/auth/tests/support/account-service-harness.ts`, which stays at 300 lines or less. It holds the setup that both AccountService specs currently copy:

- A user fixture: id 1, `darthjee`, `darthjee@example.com`, a bcrypt digest (cost 4) of `current-password`, `isAdmin: false`, `status: 'approved'` and `githubHandle: null`. It accepts optional overrides.
- Mocks for `userRepository` (`findOneBy` resolves the fixture user, `save` echoes the entity), `authService.assertAvailableForUpdate`, the abuse guard (`isLockedOut` → false, `registerFailure`, `reset`) and `tokenService.revokeUserTokens`.
- `buildService(defaultUserService: DefaultUserServiceDouble)`, which builds a real `AccountService` with a real `UserUpdateService` over the repository mock, through `asDefaultUserService` from `support/default-user-service-double.ts`.

Suggested API, modeled on the getter-backed harnesses already in `support/`, such as `auth-service-harness.ts` and `default-user-service-harness.ts`: `useAccountServiceHarness()` registers a `beforeEach` that rebuilds everything, builds `service` with `defaultUserServiceDouble()`, and returns getters for `user`, `userRepository`, `authService`, `abuseGuard`, `tokenService` and `service`. It also exposes `rebuildService(defaultUserService)`, which swaps the service a spec reads, for example for the default-user `beforeEach`. Match the existing harnesses' style and ESLint rules (jsdoc, complexity, sort-class-members).

Mock types stay narrow and typed. Do not use `any`.

## Files to Change
- `backend/src/auth/tests/support/account-service-harness.ts`: new file
