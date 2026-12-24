# Extract the GitHub module inside Integrations

Give today's GitHub-coupled code a clean internal module/folder inside Integrations (e.g. `backend/src/integrations/github/`), instead of sitting loose at the top of `backend/src/integrations/`. This is a move/reorganize step, not a behavior change: `IntegrationsGithubService`, `IntegrationsGithubIssueWriter` and their supporting result/walk types move into the new folder; `integrations-github.public.ts` keeps being the boundary file other modules (Repositories, Issues) import from, now re-exporting from the new location.

**Hard constraint (from the issue's "Architecture: module placement" section):** this module stays *inside* Integrations. `CLAUDE.md`'s boundary is explicit — "every GitHub call that uses a user's credential is made by the backend inside the Integrations module" — so this is never a new sibling top-level backend module (e.g. never `backend/src/github/`).

## Files to Change

- `backend/src/integrations/github/` (new folder) — move `integrations-github.service.ts`, `integrations-github-issue-writer.service.ts`, and their GitHub-only supporting files (`github-repo-results.ts`, `github-issue-results.ts`, `add-candidate-walk.ts`, and any GitHub-client-only file such as `github-http.ts`) here, updating their relative imports.
- `backend/src/integrations/integrations-github.public.ts` — update its imports to the new `github/` paths; its re-exported surface (service, issue writer, typed results, `walkAddCandidates`, `INTEGRATION_DELETED`/`IntegrationDeletedEvent`, `IntegrationsModule`) stays the same in this step.
- `backend/src/integrations/integrations.module.ts` — update provider registration paths for the moved files.
- A module-boundary test for the new `github/` submodule, in the same style as the existing `integrations-writer-boundary.spec.ts`: only the public export (`integrations-github.public.ts`) is reachable from outside Integrations, nothing inside `github/` is imported directly.
- Every existing Integrations test that imports a moved file by its old path needs its import updated; no test behavior changes.
