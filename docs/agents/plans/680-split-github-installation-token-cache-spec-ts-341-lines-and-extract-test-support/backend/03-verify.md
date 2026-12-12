# Verify counts, lint and the test tiers

- Check line counts: `wc -l` on the new specs and on the new support file. Every file must be 300 lines or less.
- Check the test count: run `docker-compose run --rm kerghan_tests npx jest src/integrations/tests/github-installation-token-cache` before and after the split. It must report 20 tests both times.
- Run lint (`docker-compose run --rm kerghan_tests npm run lint`), the unit and e2e suite with coverage (`docker-compose run --rm kerghan_tests npm test`) and the db tier (`docker-compose run --rm kerghan_db_tests`). Never run them on the host.
- Confirm backend coverage did not drop. `github-installation-token-cache.ts` should keep its coverage, because no test was removed.
- Documentation: the new hook is local to the token-cache specs. Add a one-line mention to the integrations test-support list in `docs/agents/modules/integrations.md` (or `docs/agents/architecture/backend/testing.md`) only if it is written for reuse. Otherwise no doc change is needed.

## Files to Change
- `docs/agents/modules/integrations.md`: optional, one line about `installation-token-cache-harness.ts` if it is meant for reuse.
