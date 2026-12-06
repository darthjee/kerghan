# Issues module and routes

The densest area. Rewrite every hit in the Issues module pages and the Issues route pages. "Product decision: #483" in `modules/issues.md` becomes a link to the Issues and Projects entry in `docs/agents/specs.md`. "(from #479)" just drops. Trailing "(#486)" / "(#NNN)" in the edge-case matrix and the required-tests tables drop next to their doc links. In `testing.md`, the "Who added it" / "Done in" lines are deleted, but which spec files and tiers exist is kept. Frontend "decisions" pages keep each decision and its reason, without numbers. Leave the `#12` input example in `frontend/linking-and-sync.md` and the sample payload in `routes/issues/github-link.md` untouched.

## Files to Change
- `docs/agents/modules/issues.md`
- `docs/agents/modules/issues/data-model.md`, `edge-cases.md`, `github-link.md`, `projects.md`, `required-tests.md`, `security.md`, `sync.md`, `testing.md`
- `docs/agents/modules/issues/frontend.md`, `frontend/decisions.md`, `frontend/states.md`, `frontend/linking-and-sync.md` (non-example hits only)
- `docs/agents/backend/routes/issues.md` and any hits in `docs/agents/backend/routes/issues/*.md` (`issues.md`, `projects.md`, `errors-and-validation.md`, `github-link.md`)
