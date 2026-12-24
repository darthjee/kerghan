# Introduce the Provider abstraction and registry

Build a real provider-keyed dispatch registry, mirroring the existing `IntegrationTypeStrategy`/`INTEGRATION_TYPE_STRATEGIES`/`IntegrationTypeRegistry` pattern (`backend/src/integrations/types/`) but keyed by `provider` instead of `type`. Register the GitHub module extracted in step 02 as the `'github'` strategy. This is the seam a future provider (GitLab, etc.) would plug into — not built in this issue, but the registry must already look things up generically rather than hardcoding "GitHub".

The registry lives inside Integrations too, for the same credential-boundary reason as step 02: resolving which provider implementation to call is itself part of the credentialed-call surface. It is exported through the existing public-boundary file, generalized from a GitHub-only export to a provider-level one.

Also add `provider` to `IntegrationRef` (today it carries `id`, `uuid`, `label`, `type`, `issuesWrite` but not `provider` — there was never a reason to, since only `'github'` integrations exist). This is what step 04 needs to validate that a repository's `integration_id` only ever points at an integration of a matching `provider`.

## Files to Change

- `backend/src/integrations/providers/provider-strategy.ts` (new) — the `ProviderStrategy` interface + `PROVIDER_STRATEGIES` DI token, analogous to `types/integration-type-strategy.ts`. Scope the interface to what Repositories actually needs today (at minimum, the equivalent of `listRepositories`/`listHandleRepositories`), not a speculative superset.
- `backend/src/integrations/providers/provider-registry.ts` (new) — the `ProviderRegistry` service, analogous to `types/integration-type-registry.ts`: a `Map<provider, ProviderStrategy>` built from the injected `PROVIDER_STRATEGIES`, `find()`/`get()` (throwing on an unknown provider).
- `backend/src/integrations/github/` — add the `'github'` `ProviderStrategy` implementation, wrapping the already-extracted `IntegrationsGithubService`.
- `backend/src/integrations/integrations.module.ts` — register `PROVIDER_STRATEGIES` (with the GitHub strategy) and `ProviderRegistry` as providers.
- `backend/src/integrations/integrations-github.public.ts` — export `ProviderRegistry` (and any provider-level types needed by Repositories) alongside the existing GitHub-specific exports.
- `backend/src/integrations/github-repo-results.ts` — add `provider: IntegrationProvider` to `IntegrationRef`.
- `backend/src/integrations/integrations-github.service.ts` — `listUsableIntegrations`/`listIntegrations` include `provider` when building `IntegrationRef`.
- A registry test mirroring `integration-type-registry.spec.ts`: lookup by provider, and the throw on an unregistered one.
