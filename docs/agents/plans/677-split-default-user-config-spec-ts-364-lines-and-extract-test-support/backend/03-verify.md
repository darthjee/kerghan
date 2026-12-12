# Verify the counts and run the checks

Before deleting the original, record the number of tests Jest reports for `default-user.config`. Run `docker-compose run --rm kerghan_tests yarn test default-user.config` on `main`. After the split, run the same command and confirm that the total is identical.

Confirm with `wc -l` that every new spec and the helper are 300 lines or less. Then run lint and the full unit suite through `docker-compose`:

- `docker-compose run --rm kerghan_tests yarn lint`
- `docker-compose run --rm kerghan_tests yarn test`

Backend coverage for `default-user.config.ts` must stay the same. Never run `yarn` or `node` on the host.

## Files to Change
- None. This step is verification only.
