# Document the harness and verify

Add a bullet for `auth/tests/support/password-reset-service-harness.ts` to the test-support list in `docs/agents/modules/auth.md`, next to the `auth-service-harness.ts` and `admin-service-harness.ts` entries. Describe what it builds and the `buildService(overrides)` rebuild hook.

Then verify through `docker-compose` only:

- `docker-compose run --rm kerghan_tests yarn lint` passes, and no new file exceeds 300 lines (`wc -l`).
- `docker-compose run --rm kerghan_tests yarn test` passes, the `PasswordResetService` test count is 38, and coverage of `password-reset.service.ts` does not drop.
- db specs (`make db-tests`) still pass.

## Files to Change
- `docs/agents/modules/auth.md`: document the new harness.
