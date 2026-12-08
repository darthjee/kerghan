# Record the baseline
Before touching anything, rebase on `main`, because sibling #653 sub-issues may have added helpers. Then
record the baseline: the number of tests the oauth-app controller e2e spec runs (counting each `it.each`
row) and the backend coverage. Run both through `docker-compose`, for example with
`--testPathPattern oauth-app.controller` on the e2e config, and put the numbers in the PR description
so the before/after counts can be compared.

## Files to Change
- None (measurement only).
