# Extract the AdminService spec harness
Create `backend/src/auth/tests/support/admin-service-harness.ts` (300 lines or less, JSDoc on exports like `auth-service-harness.ts`). It should export:

- an `AdminServiceHarness` interface with the mutable collaborators (`userRepository`, `authService`, `passwordResetService`, `mailService`, `userUpdateService`, `tokenService`), `service: AdminService`, and `buildService(defaultUserService?: DefaultUserServiceDouble): AdminService`. `buildService` rebuilds over the current collaborators and also reassigns `harness.service`, so a spec can just call `ctx.buildService(defaultUserServiceDouble(7))` in a `beforeEach`.
- `buildAdminServiceHarness(): AdminServiceHarness`, which uses the same defaults as today's top-level `beforeEach`: `assertAvailableForUpdate`, `applyUserUpdate` and `revokeUserTokens` resolve `undefined`; `issueToken`, `sendEmailTemplate` and the repository methods are bare `jest.fn()`; the service is built with `defaultUserServiceDouble()` (feature disabled).

Keep the user-repository double local to this file (`find`/`findOneBy`/`update`). Don't widen `repo-mock.test-support.ts`, because other specs depend on its shape. Import `asDefaultUserService`/`defaultUserServiceDouble`/`DefaultUserServiceDouble` from `./default-user-service-double.js`.

The stateful `seed()` repo and `expectUnprocessable()` from the approve/deny block stay in that spec (step 02). Only one spec uses them.

## Files to Change
- `backend/src/auth/tests/support/admin-service-harness.ts`: new shared harness.
