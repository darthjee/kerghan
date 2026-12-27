# PR, CI waits and merge
- `checks.sh`: pure; classifies lines of `<name> <state>` as red, pending or green. Green needs `test` succeeded and every other entry `SUCCESS`, `NEUTRAL` or `SKIPPED`.
- `pr.sh`: push, open the PR, poll it. Stop on red (exit `3`), conflict (`4`), closed PR or timeout (`5`). Retry failed `gh` queries.
- `merge.sh`: confirm (no input means no), `gh pr merge --squash --match-head-commit <sha>`, read the merge commit from GitHub.
- `main_ci.sh`: wait on that commit, reading both check runs and commit statuses.

Poll every 30 s with a 30 min timeout per wait; both can be overridden by environment variables for the tests. Failures print the reason, PR URL and manual steps left.

Test each classification, the failed query retry, the refused confirmation and each exit code.

## Files to Change
- `scripts/release/checks.sh`, `pr.sh`, `merge.sh`, `main_ci.sh` — new
- `scripts/release.sh` — source and call them
- `scripts/test/release.bats`, `scripts/test/stubs/gh` — cases
