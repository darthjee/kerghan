# Repositories and Integrations

Rewrite the hits in the Repositories and Integrations module pages and the Repositories route pages. "Product decision: #444" (`modules/repositories.md`) and "Product decision: issue #295" (`modules/integrations.md`) become links to the matching `docs/agents/specs.md` entries. "Amends #444: #444 made ..." in `sync/write-path.md` and "amends the product decision (#444)" in `github-service/add-and-deletion.md` state only the current rule for a private repo whose linked integration was deleted, with a link to the defining doc. "(added by #557)" / "(added by #463)" / "(#554)" / "(#461)" drop. In `github-service/required-tests.md`, "Done in #463" / "Owned by #463 ... #461 builds the emitter side only" become present-tense statements of which spec covers what. "Decided in #623" in `integrations/security.md` becomes a statement of the accepted residual risk. "(#606 and #622)" drops.

## Files to Change
- `docs/agents/modules/repositories.md`, `repositories/data-model.md`, `repositories/frontend.md`, `repositories/testing.md`, `repositories/sync/execution.md`, `repositories/sync/write-path.md`
- `docs/agents/modules/integrations.md`, `integrations/security.md`, `integrations/github-service/api.md`, `add-and-deletion.md`, `issues.md`, `required-tests.md`
- `docs/agents/backend/routes/repositories/listing.md`, `identity-and-sync.md`
