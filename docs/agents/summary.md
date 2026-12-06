# Documentation Summary

A 2-4 line abstract of each doc under `docs/agents/`, so an agent can decide whether to open the
full file before loading it. For a bare link-only table of contents instead, see
[index.md](index.md).

## Architecture

- **[Folder Structure](folder-structure.md)** — Top-level directory layout: what each top-level
  folder (`backend/`, `frontend/`, `proxy/`, `dockerfiles/`, `docs/`, etc.) is for.
- **[Flow](flow.md)** — Target end-to-end flow: login, repo selection persisted by the backend,
  issues fetched live client-side against GitHub, manual refresh, and the backend-stored projects
  and issues linked to GitHub issues.
- **[Architecture](architecture.md)** — Hub page splitting the architecture by concern (proxy,
  frontend, backend, modular pattern, infra) to keep agent contexts small. Read the linked area
  page relevant to your task instead of loading everything.
- **[Modules](modules/)** — Per-backend-module documentation (routes, entities, events), one
  file per module (`modules/auth.md`, `modules/mail.md`, `modules/integrations.md` and `modules/workers.md` today).
  Read the module's page before extending or consuming it.
  - **[Auth](modules/auth.md)** — Kerghan's always-on login module: `/auth/*.json` routes, the
    `auth_` tables, the JWT/refresh-token flow, and the `user.registered` and
    `password-recovery.requested` events. The environment-configured default user and its
    optional automatic login are in `modules/auth/default-user.md`.
  - **[Mail](modules/mail.md)** — Always-on, general-purpose transactional email sender. No HTTP
    surface; consumed via the exported `MailService`. `KERGHAN_EMAIL_*` config read once at boot;
    disabled by default (log-and-skip). Templated sends via `sendEmailTemplate`, backed by
    filesystem templates under `mail/templates/` read once at boot. Its consumer is the password-recovery email.
  - **[Workers](modules/workers.md)** — Always-on in-process background worker pool
    (`deku-swarm`). No HTTP surface; consumed via the exported `WorkersService` (`register`,
    `enqueue`). In-memory queues, bounded shutdown drain, four optional `KERGHAN_WORKERS_*`
    variables. No job exists yet.
  - **[Integrations](modules/integrations.md)** — Always-on module for labelled GitHub
    credentials owned by one user each (`pat`, `oauth_app`, `github_app`, one page per type
    under `modules/integrations/`): data model, owner-only access, AES-256-GCM encryption with
    `KERGHAN_INTEGRATIONS_KEY`, rate limits, the type contract and the Integrations page. Its
    exported `IntegrationsGithubService` (`modules/integrations/github-service.md`) is how the
    backend reads GitHub with a user's credential; not used for issue fetching.
  - **[Repositories](modules/repositories.md)** — Per-user GitHub repository listing: the five
    tables, the on-demand asynchronous sync (`modules/repositories/sync.md`), row statuses
    (Added / Not added / Unavailable / Unknown), security, the Repositories page, testing and
    the edge-case matrix (`modules/repositories/edge-cases.md`). The optional GitHub handle on
    the account is `modules/auth/github-handle.md`.
  - **[Issues and Projects](modules/issues.md)** — Per-user projects (optionally tied to one added
    repository) and the Kerghan issues inside them, optionally linked one to one to a GitHub
    issue and synced both ways by background workers: the four tables, the GitHub link, sync,
    security, the edge-case matrix, the frontend screens and the required-tests index, one page
    each under `modules/issues/`. Routes are in `backend/routes/issues.md`.
- **[Routes](backend/routes.md)** — Per-endpoint backend route reference, one file per domain
  under `backend/routes/` (`auth.md`, `integrations.md`, `repositories.md` and `issues.md` today), complementing the
  entity/event-focused `modules/` pages.
- **[Standalone Distribution](standalone.md)** — Running all of Kerghan in one Vault
  (Docker-in-Docker) container, `darthjee/kerghan-standalone` (online and offline variants): the
  `kerghan` client and its installer, the `~/.kerghan/` configuration, the inner compose stack,
  image versioning, the caveats (HTTPS, backing up `kerghan.env`, disk growth) and how to test it.

## Conventions

- **[Contributing](contributing.md)** — Commit guidelines (atomic, no unrelated changes,
  separate refactors) and PR standards (descriptive summary, description files when needed), plus the
  documentation rule (current state only, no issue or PR numbers).
- **[Product Definitions](product.md)** — What's decided (login/session, persisted repo
  selection, integrations as the only GitHub credential storage, issues fetched live
  client-side with no persistence of fetched issues by default, Kerghan's own projects and issues) vs. still open (the tracked-repo/label-rule data
  model) and deferred (opt-in issue persistence, history/trends, using integration credentials
  for private repos). Read it before planning any issue that introduces new entities.
- **[Issue Enhancement](issue-enhancement.md)** — Checklist of concerns (`/enhance-issue` uses
  this) for fleshing out a vague issue idea before it reaches the `Created` stage.
- **[Future](future.md)** — Consciously deferred topics (known gaps and follow-ups, not part of
  the current design) with why they were deferred and where they came from.
- **[Environment Variables](environment-variables.md)** — Every env var Kerghan's production
  deployment needs: backend runtime (Render), the cache warmer, and CircleCI deploy-pipeline
  secrets — with each one marked as actually consumed by code or still reserved. Update it
  whenever a "reserved" var gets wired up or a new one is added.

## API caching

- **[API Caching](architecture/caching.md)** — Single source of truth for API caching: Tent
  shared-caches every 2xx `*.json` response unless it carries `X-Skip-Cache`; every route
  declares a `public`/`user-scoped`/`never` class with `@CachePolicy()` (enforced by a spec),
  which drives `X-Skip-Cache` and `Cache-Control`; 10s stale-while-revalidate; writes clear the
  collection/entity entries; only `public` GET endpoints may be warmed by Navi.

## External tooling

- **[External Tooling](external.md)** — Hub linking the full usage guides for the non-Kerghan
  tools the project depends on: Tent (proxy), Navi (cache warmer), and navi-hey-client (Navi's
  CLI/library). Read the linked guide before making changes involving that tool.
- **[Cache Warmer](cache-warmer.md)** — How Kerghan uses Navi to warm the Tent proxy cache after
  each production release; used by the `cache` agent. Given Kerghan's multi-tenant model, most
  endpoints are excluded from warming by default. Also documents the per-user cache Tent is
  developing, expected to eventually replace `X-Skip-Cache` for user-scoped reads.

## Specs, Plans & Issues

- **[Specs](specs.md)** — Permanent hub for temporary feature specs under `specs/<feature>/`:
  purpose, lifecycle (first sub-issue writes them, last one folds them into the permanent docs
  and deletes them), conventions, and the list of active specs (none today).
- **[Plans](plans/)** — Implementation plans for ongoing or upcoming features, one directory per
  issue (`<issue_id>_<topic>/`).
- **[Issues](issues/)** — Detailed specs for open issues, one file per issue
  (`<issue_id>_<issue_name>.md`).
