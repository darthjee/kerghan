# Verify counts, sizes, lint and coverage

1. Run `docker-compose run --rm kerghan_tests yarn jest src/integrations/tests/oauth-app.strategy --json` and confirm `numTotalTests` equals the baseline from step 01. State both numbers in the commit message.
2. Run `wc -l` over the four specs and `support/oauth-app-strategy-harness.ts`. Each must be ≤ 300 lines.
3. Check that every security-relevant assertion from the issue is still present:
   - the canary-log `afterEach`, through `useOauthAppStrategy`, in all four files
   - `gho_…` masking
   - revoking non-`gho_` tokens, and still throwing when that revocation fails
   - `onDelete` revoking through `/applications/{client_id}/token`, a no-op for an undecryptable row or while disabled
   - `bad_verification_code` → a counted invalid credential with no further call
4. Run the full backend suites through docker-compose: `yarn lint`, `yarn test` (`yarn coverage` to confirm coverage does not drop) and `yarn test:db`. In particular, the other 15 callers of `rejection()` must still type-check and pass.

## Files to Change
- None beyond step 02. Fix whatever these checks flag in the files from steps 01–02.
