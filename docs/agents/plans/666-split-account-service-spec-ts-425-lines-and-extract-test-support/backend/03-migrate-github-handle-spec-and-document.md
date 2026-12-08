# Migrate the github-handle spec and document the harness

Replace the local setup in `backend/src/auth/tests/account.service.github-handle.spec.ts` (the user fixture, the four mocks, `beforeEach` and `buildService`) with the harness from step 01. Keep its `ACCOUNT_MESSAGE` constant, its local `expectGuardUntouched()` helper (or rebuild it on the harness's `abuseGuard` getter) and every `describe`/`it` block unchanged. Only the setup lines change. Its test count must match the baseline.

Then document the harness in `docs/agents/architecture/backend/testing.md`, next to the existing `support/` entries in the "Unit specs" bullet. Say that `auth/tests/support/account-service-harness.ts` builds a real `AccountService` over typed doubles, name what it exposes, and say that `account.service.*.spec.ts` uses it. If `docs/agents/modules/auth.md` has a tests/support listing, add a one-line pointer there too.

Finally, run lint and the full backend test and coverage suite through `docker-compose`, and confirm that the test count and coverage match the baseline.

## Files to Change
- `backend/src/auth/tests/account.service.github-handle.spec.ts`: setup replaced by the harness
- `docs/agents/architecture/backend/testing.md`: harness documented
- `docs/agents/modules/auth.md`: one-line pointer, only if it lists test support helpers
