# Document the harness and verify

Document `useAuthControllerHarness()` in `docs/agents/architecture/backend/testing.md`, in the **Unit specs** bullet next to the `account-service-harness.ts` example. Say briefly what it provides (`user`, `authService`, `res`, `buildController({ configService?, accountService? })`, plus `authResult`/`requestWith`/`defaultConfigService`/`responseMock`) and that every `auth/tests/auth.controller.*.spec.ts` uses it.

Then verify, through `docker-compose` only:
- `wc -l` on every new or changed spec and helper: each is 300 lines or less.
- The test count across `auth.controller.*.spec.ts` (unit, not e2e) is 25. Compare `yarn test --verbose` output before and after, or count the `it` blocks plus the `it.each` cases.
- `yarn lint`, `yarn coverage` (unit + e2e, no coverage drop) and `kerghan_db_tests` (`yarn test:db`) all pass.

## Files to Change
- `docs/agents/architecture/backend/testing.md` — mention `auth/tests/support/auth-controller-harness.ts` and `useAuthControllerHarness()`.
