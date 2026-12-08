# Extract the DefaultUserService harness

Create `backend/src/auth/tests/support/default-user-service-harness.ts`, kept at 300 lines or less and documented with JSDoc like the sibling harnesses. It exports:

- `DEFAULT_USER_PASSWORD` (today's `PASSWORD`) and `ENABLED_DEFAULT_USER_SETTINGS` (today's `ENABLED_SETTINGS`), with the same values.
- `duplicateEntryError(): QueryFailedError`, unchanged.
- A `DefaultUserServiceHarness` interface with `userRepo` (from `createInMemoryRepo<User>()` in `support/in-memory-repo.ts`), `tokenService` (`revokeUserTokens`/`issueTokens` jest mocks, with the same resolved values as today), `logger` (`info`/`warn` mocks), `buildService(overrides?: Partial<DefaultUserSettings>)` and `seedUser(attrs: Partial<User>)`.
- `createDefaultUserServiceHarness(): DefaultUserServiceHarness`. It builds fresh doubles on each call, so each spec calls it in its own `beforeEach` and keeps the per-test isolation it has today.

Reuse `createInMemoryRepo`. Do not duplicate it.

## Files to Change
- `backend/src/auth/tests/support/default-user-service-harness.ts`: new harness.
