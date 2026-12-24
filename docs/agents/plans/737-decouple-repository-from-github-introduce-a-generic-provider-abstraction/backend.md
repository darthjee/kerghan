# Backend Plan: Decouple Repository from GitHub — introduce a generic Provider abstraction

Main plan: [plan.md](plan.md)

## Steps

- [01 — Add Repository.provider column](backend/01-add-provider-column.md)
- [02 — Extract the GitHub module inside Integrations](backend/02-extract-github-module.md)
- [03 — Introduce the Provider abstraction and registry](backend/03-introduce-provider-registry.md)
- [04 — Wire Repositories through the Provider registry](backend/04-wire-repositories-through-provider.md)

## CI Checks

- `backend`: `yarn coverage` (CI job: `backend_tests`)
- `backend`: `yarn test:db` (CI job: `backend_db_tests`)
- `backend`: `yarn lint` (CI job: `backend_checks`)

## Notes

- No second provider is implemented here (GitLab, etc.) — `'github'` is the only real `provider` value this issue ships with. See the issue's Scope section.
- No `'itself'` provider: Kerghan already covers "issues with no GitHub repo" via `Project.repository` being optional; this issue does not touch that model.
- No API shape change: `provider` is an internal column, not surfaced in the Repositories listing response in this issue.
- Exactly which files move into the new `backend/src/integrations/github/` submodule, and the precise shape of the generalized public export, are implementation judgment calls — the issue's "Architecture: module placement" section is the authority on the placement rule (GitHub module and the provider registry both stay inside Integrations, never a new sibling top-level backend module), not a specific file list.
- Every step must leave the existing Repositories sync/listing test suites passing unchanged — this issue must not change observable behavior for any existing repository.
