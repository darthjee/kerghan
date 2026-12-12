# Verify counts, lint and suites

1. Confirm that every resulting file is at 300 lines or less: `wc -l backend/src/auth/tests/auth.controller.auto-login*.e2e-spec.ts backend/src/auth/tests/support/auto-login-e2e.ts`.
2. Confirm the `it` count is still 23 across the three specs: `grep -cE '^\s*it\(' …`. Also diff the assertions against `main` to check that none are dropped or weakened, especially the cookie attributes and TTLs, never-cacheable, the `X-Forwarded-For` trusted hops, `admin_denied` revocation, and the pending user staying unauthenticated.
3. Run through `docker-compose`, never on the host:
   - `docker-compose run --rm kerghan_tests yarn lint`
   - `docker-compose run --rm kerghan_tests yarn coverage`, checking that coverage does not drop
   - `docker-compose run --rm kerghan_db_tests`

## Files to Change
- None (verification only).
