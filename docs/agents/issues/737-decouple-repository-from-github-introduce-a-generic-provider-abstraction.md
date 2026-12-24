# Issue: Decouple Repository from GitHub — introduce a generic Provider abstraction

## Description
Today a repository in Kerghan is either connected to a GitHub repository or not — GitHub-specific logic is baked directly into the repositories/integrations code. This issue introduces a generic **Provider** concept: a repository is connected to a provider, and GitHub becomes just one provider implementation among others (GitLab, another Kerghan instance, etc., later). Providers are what connect to an integration/credential — not the repository directly.

This is the first phase of the migration only: extract today's GitHub-coupled code into its own GitHub module, introduce the Provider abstraction, and add a column on the repository entity indicating which provider it belongs to. Today `'github'` is the only real value; no second provider is built here.

### Naming
The codebase already uses "source" terminology for a different concept: how a repository was *discovered during sync* (`repositories_sources` table, `SourceRunner`, `source_key`, `HANDLE_SOURCE_KEY`/`integrationSourceKey` — public handle listing vs. a specific integration's listing). That stays as-is; it is not touched by this issue.

The new GitHub/GitLab-style abstraction is called **Provider** instead, to avoid colliding with that existing terminology — e.g. `Repository.provider` column, a `Provider` abstraction/module. This name was already in partial use: `integration-enums.ts` already defines `INTEGRATION_PROVIDERS = ['github']` / `IntegrationProvider` on `Integration` — which remote system a credential talks to, as opposed to `Integration.type` (`pat`/`oauth_app`/`github_app`), the credential *mechanism* for a given provider. Reusing "Provider" for `Repository` is consistent with that, not a second, clashing meaning.

### Provider ↔ Integration relationship
- `Repository.provider` mirrors/extends the existing `IntegrationProvider` enum: `['github']` today, `'gitlab'` etc. later.
- `Repository.integration_id` is unchanged — it still links a repo to the specific credential backing it — except it must now only ever point at an `Integration` whose `provider` matches the repo's `provider`.
- The two columns are complementary, not competing: `provider` says *what kind* of remote, `integration_id` says *which credential* (relevant only when the provider needs one, e.g. a private GitHub repo).
- The new GitHub module absorbs today's GitHub-specific logic (`IntegrationsGithubService`, `IntegrationsGithubIssueWriter`, the sync `listRepositories` call); `provider: 'github'` is what tells the generic Repositories code to route there.
- This issue builds a real provider-keyed dispatch registry now, mirroring `IntegrationTypeStrategy`/`INTEGRATION_TYPE_STRATEGIES` but keyed by `provider` instead of `type` — the generic Repositories code looks up the provider module through the registry rather than hardcoding a call to the GitHub module, even though GitHub is the only registered implementation today.

## Problem
GitHub-specific logic is baked directly into the Repositories module (and reached via the Integrations module), with no abstraction boundary for "which remote system backs this repo." Adding any future provider (GitLab, another Kerghan instance) would mean threading GitHub-specific assumptions apart from scratch, instead of plugging a new implementation into an existing seam.

## Expected Behavior
No observable change for users or existing data: every existing repository backfills to `provider: 'github'` and keeps working exactly as it does today (same sync, same listing, same Add flow). Internally, GitHub-specific calls now route through a provider-keyed registry instead of being called directly by name, and `Repository.integration_id` can only ever reference an `Integration` of the matching `provider`.

## Solution

### Scope
- **No `'itself'` provider in this issue.** Kerghan already supports "issues with no GitHub repo" via `Project.repository` being optional (a project with no linked repository at all — see `docs/agents/modules/issues/projects.md`). That already covers the need; a `Repository` row with a non-external provider is a different mechanism and is explicitly **not** part of this issue. `Repository.provider` has exactly one real value (`'github'`) when this issue ships.
- Whether/how a future "Repository with provider=itself" should someday unify with or replace the no-repository project model is an open future question, not decided and not an owner issue yet — raise it separately if it comes up again.
- In scope: extracting the GitHub-coupled code into its own module, introducing the `Provider` abstraction/enum, and adding `Repository.provider` (backfilled to `'github'` for every existing row), plus the provider-keyed dispatch registry.
- Out of scope: any actual second provider (GitLab, etc.), and any new way to create a non-GitHub-backed repository.

### Architecture: module placement
The new GitHub module stays **inside the Integrations module** (e.g. `backend/src/integrations/github/`), not as a new sibling top-level backend module. `CLAUDE.md`'s boundary is explicit: "every GitHub call that uses a user's credential is made by the backend inside the Integrations module." The GitHub-coupled code already lives there today (`integrations-github.service.ts`, `integrations-github-issue-writer.service.ts`); "extracting it into its own module" means giving it a clean internal module/folder with its own boundary file, not moving it out of Integrations.

For the same reason, the provider registry (the `Map<provider, ProviderStrategy>` lookup, mirroring `IntegrationTypeRegistry`) also lives in Integrations, exported through the existing public-boundary file (today `integrations-github.public.ts`, generalized to a provider-level export). Repositories keeps consuming it the same way it consumes `IntegrationsGithubService` today — through that public export, never reaching into Integrations' internals.

### Data migration
- Add `repositories.provider`, backfilled to `'github'` for every existing row in the same migration (every row today is GitHub-backed, so this is total and lossless).
- `integration_id` keeps its current values; no backfill needed there, only the new validation that it must reference an `Integration` of a matching `provider` going forward.

### Alternative solutions considered
Considered and rejected: a polymorphic/STI design (separate `github_repositories`, future `gitlab_repositories` tables joined to a base `repositories` row) instead of a flat `provider` enum column + strategy registry. Rejected because it's a bigger, riskier migration than this groundwork needs, and it breaks from the flat-enum + registry pattern the codebase already uses for `Integration.provider`/`Integration.type` — the enum + registry approach stays consistent with that existing convention.

### Edge cases
| Case | Expected behavior |
|---|---|
| A repository's `integration_id` is set to an integration of a different `provider` | Rejected — same kind of validation as today's "owned link" check in `RepositoriesService#ownedLink`, extended to also compare `provider`. |
| A provider has no registered strategy (should never happen with only `'github'` registered) | The registry's `get()` throws, same as `IntegrationTypeRegistry` does for an unknown `type` — fails loudly, never silently falls back. |
| Existing sync/listing behavior for already-added repositories | Unchanged — this is an internal extraction, not a behavior change; every current repo keeps working exactly as before, now routed through the registry to the same GitHub module. |

### Backward compatibility
- Purely an internal refactor: no API shape change. `provider` is not added to the Repositories listing response in this issue — it's an internal column, not yet surfaced to the frontend (nothing today needs to show it, since there's only one provider).
- No behavior change for existing users/data: every existing repository backfills to `provider: 'github'` and keeps working exactly as it does today.

### Testing strategy
- A registry test mirroring `integration-type-registry.spec.ts`: lookup by provider, and the throw on an unregistered one.
- A module-boundary test for the new GitHub submodule, in the same style as the existing boundary tests (e.g. `integrations-writer-boundary.spec.ts`): only the public export is reachable from outside Integrations.
- A migration test asserting every pre-existing row backfills to `provider: 'github'`.
- Regression coverage: the existing Repositories sync/listing test suites must keep passing unchanged, since this issue must not change observable behavior.

### Performance & security considerations
- No new attack surface: GitHub credentials keep being handled exclusively inside the Integrations module (see Architecture above), consistent with `CLAUDE.md`'s "GitHub credentials stay in the backend" boundary.
- No performance impact expected: the registry lookup is an in-memory `Map` read (same cost as the existing `IntegrationTypeRegistry`), and the extraction changes code organization, not the GitHub calls themselves.

## Benefits
- Lays the groundwork for a second provider (GitLab, another Kerghan instance) to plug into an existing registry seam instead of requiring another large refactor.
- Keeps the codebase consistent with its own established conventions: the flat-enum + strategy-registry pattern already used for `Integration.type`, and the existing module-boundary ("public export only") discipline.
- No risk to existing users or data: the change is internal and behavior-preserving.
