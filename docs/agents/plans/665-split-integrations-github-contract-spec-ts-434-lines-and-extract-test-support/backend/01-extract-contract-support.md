# Extract the contract support helper

Before touching the spec, run it once through docker-compose and record how many tests Jest runs for it (for example `docker-compose run --rm kerghan_tests yarn test --verbose src/integrations/tests/integrations-github.contract.spec.ts`). Step 03 compares against this.

Create `backend/src/integrations/tests/support/integrations-github-contract.ts` (300 lines or less, JSDoc on each export as the existing support files have) and move into it, unchanged:

- Constants: `USER`, `PAGE`, `REPO`, `LISTINGS`, `ALL`, `ISSUE_REPO`, `NUMBER`, `CHANGES`, `ISSUE_OPERATIONS`, `ISSUE_READ_WRITE`, `MINT_PATH`.
- Types: `ContractRow`, `IssueAnswer`, `IssueServices`.
- Row tables: `AUTHENTICATED_ROWS`, `ISSUE_ROWS`.
- Helpers: `call()`, `fakeResult()`, `callIssue()`, `fakeIssueResult()`.
- The `minted()` mint-201 response helper, currently local to the `with a github_app integration` describe. Export it only if more than one new spec uses it. Otherwise it stays local to that spec.

Keep every value the same (`REPO = githubRepo({ private: true })` and the rest) so each builder case resolves exactly as it did before. If a constant name clashes with an export that a spec also imports from another support file, prefer the existing export, as long as it's the same value.

## Files to Change
- `backend/src/integrations/tests/support/integrations-github-contract.ts` — new shared contract helper.
