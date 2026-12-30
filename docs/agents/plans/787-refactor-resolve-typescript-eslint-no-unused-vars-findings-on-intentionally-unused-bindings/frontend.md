# Frontend Plan: Resolve no-unused-vars findings

Main plan: [plan.md](plan.md)

## Shared contracts

None.

## Implementation Steps

### Step 1 — Remove the unused `node` binding

In `BodyInput`, copy `props` and delete `node` before spreading onto `<input>`, and drop the
`eslint-disable` comment. `node` must still never reach the DOM element.

## Files to Change

- `frontend/assets/js/components/resources/issues/body/IssueBodyMarkdown.jsx` — `BodyInput`

## CI Checks

- `frontend`: lint and tests through `docker-compose run` (see `.circleci/config.yml`)
