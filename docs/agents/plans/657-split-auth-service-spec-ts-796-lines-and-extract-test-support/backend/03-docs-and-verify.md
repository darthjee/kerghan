# Update docs and verify

1. In `docs/agents/modules/auth.md` (Testing section), replace the `auth/tests/auth.service.spec.ts` bullet. List the five `auth.service.<method>.spec.ts` files and `auth/tests/support/auth-service-harness.ts`, saying what the harness provides. Keep the note that these specs port the old `Authenticator_spec.js`/`Registrar_spec.js` coverage plus JWT/refresh/logout behavior. If the harness is meant for reuse beyond `AuthService` specs, also mention it in `docs/agents/architecture/backend/testing.md`. Otherwise leave that file alone.
2. Verify:
   - `wc -l` on every new spec and helper shows 300 lines or less.
   - The `it(` count across the five new specs equals the original 62. Count from `git show main:backend/src/auth/tests/auth.service.spec.ts`. The `assertAvailableForUpdate` cases are generated in a loop, so compare the Jest test totals rather than only a `grep` count.
   - `grep -rn "auth.service.spec" docs backend` returns no stale references (issue and plan files excepted).
   - Lint, unit (with coverage) and db specs pass through `docker-compose`, and backend coverage does not drop.

## Files to Change
- `docs/agents/modules/auth.md`: point the Testing section at the new spec files and harness.
- `docs/agents/architecture/backend/testing.md`: only if the harness is documented for wider reuse.
