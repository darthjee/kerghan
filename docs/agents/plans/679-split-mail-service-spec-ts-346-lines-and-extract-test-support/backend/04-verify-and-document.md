# Verify counts, coverage and docs
- Before step 1, record the number of executed `MailService` tests: run the spec with `--verbose`, so that both `describe.each` expansions are counted. Confirm the same total across the three new files.
- Confirm with `wc -l` that every new file is at 300 lines or less.
- Run lint, unit/coverage, e2e and db specs through `docker-compose`, and confirm backend coverage did not drop.
- Document `useMailServiceHarness()` and the shared fixtures in `docs/agents/modules/mail.md` (testing notes), since other mail specs can reuse them. Per the conventions, do not cite issue or PR numbers there.

## Files to Change
- `docs/agents/modules/mail.md`: a short note on `tests/support/mail-service-harness.ts`.
