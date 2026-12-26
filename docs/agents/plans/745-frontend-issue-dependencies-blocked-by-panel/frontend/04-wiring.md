# Page wiring and static checks

Render `DependencyPanel` in `IssuePageHelper` right after the link panel slot, keyed by the issue id, passing the
project id, the issue and `onNotFound`. Close, Reopen and Delete stay untouched.

Add specs asserting that the actions get no new disabled or warning state, and that the new folder has no
`dangerouslySetInnerHTML` (extend `securityStaticSpec.js` if it does not already cover it).

Relies on: [frontend.md](../../../specs/issue-dependencies/frontend.md#security), [required tests](../../../specs/issue-dependencies/frontend.md#required-tests).

## Files to Change
- `frontend/assets/js/components/resources/issues/pages/show/IssuePageHelper.jsx` — render the panel.
- `frontend/specs/assets/js/components/resources/issues/` — page, actions and static specs.
