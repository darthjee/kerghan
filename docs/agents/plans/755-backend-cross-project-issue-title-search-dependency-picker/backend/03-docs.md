# Docs and spec

- `docs/agents/backend/routes/issues.md`: add the route (the count goes from 23 to 24) and state that it is the one
  issue route not nested under a project.
- `docs/agents/backend/routes/issues/issues.md`: the route's body, response and ordering.
- Spec `api.md`: add the route. Spec `frontend.md`: the picker bullet names it.

Editing the spec changes its revision, so #745's plan stamp will report drift; re-stamp it there.

Relies on: [api.md](../../../specs/issue-dependencies/api.md), [frontend.md](../../../specs/issue-dependencies/frontend.md#issue-page-the-blocked-by-panel).

## Files to Change
- The four docs above.
