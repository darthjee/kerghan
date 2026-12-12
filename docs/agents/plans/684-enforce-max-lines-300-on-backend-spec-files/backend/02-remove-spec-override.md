# Remove the spec max-lines override

In the last config entry of `backend/eslint.config.mjs` (the one matching `**/*.spec.ts`, `**/*.e2e-spec.ts`, `**/*.db-spec.ts`), delete the whole `rules` block: the comment `// Test doubles/fixtures legitimately grow past the source file limit.` and `'max-lines': 'off'`. Keep `files` and `languageOptions.globals` (`...globals.jest`) unchanged. Specs then inherit `'max-lines': ['warn', { max: 300 }]` from the source entries.

Verify:

1. `docker-compose run --rm kerghan_tests yarn lint` reports no `max-lines` warning for any spec file (apart from any offenders tracked in the follow-up issue from step 01).
2. Sanity check: temporarily pad a spec past 300 lines, rerun lint, confirm a `max-lines` warning appears for it, then revert the padding. Do not commit it.

## Files to Change

- `backend/eslint.config.mjs` — remove the spec-only `rules` block with the `max-lines` override.
