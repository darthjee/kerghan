# Wire Repositories through the Provider registry

Switch the generic Repositories code from calling `IntegrationsGithubService` directly to looking up the provider implementation through `ProviderRegistry` (both exported from `integrations-github.public.ts`, same consumption pattern as today — Repositories never reaches into Integrations' internals). Add the validation that a repository's `integration_id` must reference an `Integration` whose `provider` matches the repository's own `provider`.

This step must not change observable behavior: every existing repository backfilled to `provider: 'github'` in step 01 keeps syncing/listing exactly as before, now routed through the registry to the same GitHub strategy registered in step 03.

## Files to Change

- `backend/src/repositories/repositories.service.ts` — `#ownedLink` (around the existing `integrationId === null` / `owned.some(...)` check) extended to also compare `provider`: an integration can only be linked to a repository of the same `provider`. Resolve calls to the GitHub module through `ProviderRegistry.get(repo.provider)` instead of the hardcoded `IntegrationsGithubService` import, where this service makes such calls.
- `backend/src/repositories/source-runner.ts` — `#fetch` (`listHandleRepositories`/`listRepositories` calls) resolves its target through the provider registry rather than calling `this.github` directly; the handle-based (public) path stays `'github'`-specific since there is no other provider to be a public handle of.
- `backend/src/repositories/repositories.module.ts` — import whatever new export(s) Integrations now provides (`ProviderRegistry` alongside `IntegrationsGithubService`).
- `docs/agents/modules/repositories.md` and `docs/agents/modules/integrations/github-service.md` — update "Module boundaries and ownership" / the exported-service description to mention the new `github/` submodule and the provider registry, so the docs stay in sync with the new boundary.
- Regression coverage: update the existing Repositories sync/listing unit and DB-backed test suites (`sync-runner`, `source-runner`, `repositories.service` specs, etc.) only as needed for the new call shape — their assertions about behavior must keep passing unchanged.
