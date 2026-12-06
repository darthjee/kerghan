# Extract the AuthService harness

Create `backend/src/auth/tests/support/auth-service-harness.ts` (300 lines or less, with JSDoc on its exports) holding the setup every `AuthService` spec shares:

- The double types: the `TokenService` double, `{ emit }`, `{ recover, resetPassword }` and `{ autoLogin }`.
- A factory such as `buildAuthServiceHarness()` that returns fresh doubles with the same default behavior as today's root `beforeEach`. The defaults are:
  - `refreshTokenRepository.update` resolves `{ affected: 1 }`.
  - `issueTokens` echoes the user with `signed-access-token`/`new-refresh-token`.
  - `hashToken` returns `hashed:<token>`.
  - `revokeUserTokens`/`revokeToken` resolve `undefined`.
  - `findActiveToken` and `autoLogin` resolve `null`.
  - `UserApprovalConfig(false)`.
- A way to build the service from the harness. Keep it rebuildable, for example `harness.buildService()`, because `register` specs switch approval on.
- The shared `activeToken` and `activeSession` fixtures, used by both `refresh` and `status`.

Reuse `repoMock`/`RepoMock` from `repo-mock.test-support.ts` instead of redefining them. Leave `stubExpiredRefreshToken`/`stubRevokedRefreshToken` out unless step 02 needs them to keep `auth.service.refresh.spec.ts` at 300 lines or less. Even then, they could be exported from the harness taking the repository mock as a parameter.

Keep the original spec passing against the harness, or switch it over as part of step 02, so the work never leaves a broken intermediate commit.

## Files to Change
- `backend/src/auth/tests/support/auth-service-harness.ts`: new shared harness.
