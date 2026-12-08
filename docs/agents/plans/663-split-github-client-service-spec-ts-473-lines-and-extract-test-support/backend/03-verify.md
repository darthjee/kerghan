# Verify counts, lint and coverage

1. Confirm the new specs together hold **26** `it` blocks, matching the original file. For example, run `grep -cE "^\s*it\(" backend/src/integrations/tests/github-client.service.*.spec.ts` and compare the sum to 26.
2. Confirm every new spec and helper file is at 300 lines or less (`wc -l`).
3. Run, through `docker-compose` only (never on the host):
   - `docker-compose run --rm kerghan_tests yarn lint`
   - `docker-compose run --rm kerghan_tests yarn test`. Coverage for `github-client.service.ts` must not drop.
   - the db specs (`yarn test:db`) as the CI `backend_db_tests` job runs them. This change has no db specs, so this only checks nothing else broke.
4. If the harness is meant for reuse by other specs, add a short entry for it next to the existing test-support notes in `docs/agents/modules/integrations.md`. Do not cite issue numbers.

## Files to Change
- `docs/agents/modules/integrations.md`: only if the harness is documented for reuse.
