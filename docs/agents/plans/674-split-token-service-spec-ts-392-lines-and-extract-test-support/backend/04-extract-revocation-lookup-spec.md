# Extract the revocation and lookup spec and delete the original

Create `backend/src/auth/tests/token.service.revocation-lookup.spec.ts` with `describe('TokenService', ...)`. In `beforeEach`, call `buildTokenServiceHarness()` and create `service` with `harness.buildService()`.

Move these blocks verbatim, keeping their `describe` and `it` titles:

- `hashToken` (2 tests), including the known-answer digest for `'abc'`;
- `revokeToken` (1 test);
- `revokeUserTokens` (3 tests);
- `findActiveToken` (5 tests), with its local `activeRow` fixture and `sha256` helper. Keep `activeRow.expiresAt` computed inside the `describe` block, as it is today.

That makes 11 tests. Keep only the imports that are still used (`createHash`, and `IsNull` and `Not` from `typeorm`).

Then delete `backend/src/auth/tests/token.service.spec.ts`.

Verify the result:

1. The three new specs contain 35 `it` blocks in total (14 + 10 + 11).
2. Every new spec and the harness are under 300 lines.
3. `docker-compose run --rm kerghan_tests yarn lint` passes.
4. `docker-compose run --rm kerghan_tests yarn coverage` passes, and coverage of `src/auth/token.service.ts` does not drop.

## Files to Change
- `backend/src/auth/tests/token.service.revocation-lookup.spec.ts` — new spec with 11 tests.
- `backend/src/auth/tests/token.service.spec.ts` — deleted.
