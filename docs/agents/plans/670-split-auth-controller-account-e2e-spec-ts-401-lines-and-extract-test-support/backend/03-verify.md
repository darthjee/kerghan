# Verify the test count, lint and coverage

- Re-run the step 01 command, writing to `/tmp/after.json`. Its `numTotalTests` must equal the baseline. Put both numbers in the PR description.
- `wc -l` each touched spec and `support/account-requests.ts`. Every one must be 300 lines or less.
- `docker-compose run --rm kerghan_tests yarn lint` must show no new warnings (including `max-lines`) or errors.
- `docker-compose run --rm kerghan_tests yarn coverage`: all green, and backend coverage must not drop.
- `docker-compose run --rm kerghan_db_tests`: all green.
- Diff the moved tests against the original. The only allowed changes are the `patchAccount` → `patchAccountRequest` swap and the lockout loops → `exhaustAccountAttempts`. The security-relevant assertions listed in the issue must be present word for word.

## Files to Change
- None. This step only verifies.
