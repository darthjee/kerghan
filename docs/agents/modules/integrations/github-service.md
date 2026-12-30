# Integrations — GitHub service

What the Repositories module gets from the [Integrations module](../integrations.md): the exported
`IntegrationsGithubService`, the single GitHub client behind it, the `integration.deleted` event
and the rules for credentials that stop working. Part of the Integrations module.

## Summary

The Integrations module exports **`IntegrationsGithubService`** (from `IntegrationsModule`), with
fixed, `GET`-only operations and no generic `request(path)`: `listUsableIntegrations`,
`listIntegrations`, `listRepositories`, `listHandleRepositories`, `getRepository`, `listOpenIssues`, `getIssue`,
`probeIssues`, `getBlockedBy` and `getParentIssue`. The non-`GET` calls, `updateIssue`,
`addBlockedBy`, `removeBlockedBy`, `addLabels`, `removeLabel`, `addSubIssue` and `removeSubIssue`, live on the separate exported
**`IntegrationsGithubIssueWriter`** ([issues](github-service/issues.md)). Both, and their
GitHub-only result/walk types, live inside `integrations/github/` — a clean internal submodule,
still inside Integrations (never a sibling top-level backend module). Other modules
import it only through `integrations/integrations-github.public.ts`. Results are typed and
normalised, never a raw `Response`; the integration is always loaded scoped to the user. The full
signatures, result types, endpoints and GitHub App installation tokens are in
[API](github-service/api.md#exported-service).

### Provider registry

`Repository.provider` (today, always `'github'`) is the generic Repositories code's handle on
*which* remote system backs a row — GitLab or another Kerghan instance, later. Resolving it to an
implementation goes through **`ProviderRegistry`**, exported the same way as
`IntegrationsGithubService` (through `integrations-github.public.ts`): a `Map<provider,
ProviderStrategy>` lookup, mirroring `IntegrationTypeRegistry`/`IntegrationTypeStrategy`
but keyed by `provider` instead of `type`. `GithubStrategy` (`integrations/github/github.strategy.ts`)
is the only registered strategy today, wrapping `IntegrationsGithubService`'s `listRepositories` /
`listHandleRepositories`. A repository's `integration_id` may only ever reference an `Integration`
whose `provider` matches the repository's own.

## Pages

| Page | Read it when |
|------|--------------|
| [API](github-service/api.md) | You need the exported service, its signatures and results, the unauthenticated calls, the GitHub endpoints and parameters, or how GitHub App installation tokens are minted. |
| [Issues](github-service/issues.md) | You need the issue reads, the issue writer, per-operation token permissions, issue redirects or the issue contract specs. |
| [Status and errors](github-service/status-and-errors.md) | You need what happens on a `401` (invalid status, compare-and-set), which integrations are usable, or how GitHub errors map to results. |
| [Add and deletion](github-service/add-and-deletion.md) | You work on the Add flow (access link, re-check candidates, shared 502 / 503 helpers), the `integration.deleted` deletion hook, or the unauthenticated budget tracker. |
| [Required tests](github-service/required-tests.md) | You write or review the tests the GitHub service must have. |
