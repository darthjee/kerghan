# Plan: Decouple Repository from GitHub — introduce a generic Provider abstraction

Issue: [737-decouple-repository-from-github-introduce-a-generic-provider-abstraction.md](../issues/737-decouple-repository-from-github-introduce-a-generic-provider-abstraction.md)

## Overview

Extract today's GitHub-coupled code into its own submodule inside Integrations, introduce a generic `Provider` abstraction (a strategy registry keyed by provider, mirroring the existing `IntegrationTypeStrategy`/`IntegrationTypeRegistry` pattern), and add a `provider` column on `Repository` (backfilled to `'github'` for every existing row). This is purely an internal refactor with no observable behavior change and no second provider implementation — see [backend.md](backend.md) for the full plan.

See [backend.md](backend.md) for the full plan.
