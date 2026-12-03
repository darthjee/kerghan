# Feature Specs

Permanent hub for **feature specs**: temporary, agreed definitions of a multi-issue feature that
its implementation sub-issues build against. This hub is never deleted; the feature folders it
lists are.

## Purpose

`docs/agents/specs/<feature>/` holds one feature's definition while its sub-issues are being
built. While the folder exists, it is the **source of truth** for that feature: implementation
issues read it instead of making their own decisions about the data model, API, security or UI.

A spec folder is not a plan (`plans/` holds per-issue implementation steps) and not an issue
file (`issues/` holds one issue's description). It is the shared definition several issues and
plans point at.

## Lifecycle

1. A feature's **first** sub-issue writes the specs under `docs/agents/specs/<feature>/` and adds
   an entry to [Active specs](#active-specs) below.
2. The implementation sub-issues build against the specs. A sub-issue that changes a decision
   updates the spec in the same PR.
3. The feature's **last** sub-issue folds the lasting content into the permanent docs
   (`product.md`, `modules/`, `backend/routes/`, `environment-variables.md`, …). It also updates
   the area's row in `.claude/agents/product-owner.md`'s map of decided areas, so it points at the
   permanent docs instead of the spec folder.
4. That last sub-issue then deletes `docs/agents/specs/<feature>/` (and, for a feature that uses
   an index file beside its folder, `docs/agents/specs/<feature>.md` too) and moves its entry from
   [Active specs](#active-specs) to [Completed specs](#completed-specs), pointing at the permanent
   docs that now hold it.

This hub itself is never deleted, even when no spec is active.

Root instruction files (`CLAUDE.md`, `AGENTS.md`) link to this hub, never to a feature's spec
folder or to the permanent docs it was folded into. When a spec moves or completes, only this
file changes.

## Conventions

- **One `README.md` per feature**: overview, purpose, scope, the product decision behind it, and
  an index linking every other file in the folder. **Exception:** a feature may use an index file
  beside its folder instead (`docs/agents/specs/<feature>.md` plus
  `docs/agents/specs/<feature>/*.md`), as Issues and Projects used. For that layout, the fold step
  deletes **both** the index file and the folder.
- **Files split by concern** (e.g. `model.md`, `api.md`, `security.md`, `ui.md`), so each
  implementation issue reads only what it needs.
- **Per-variant files in a subfolder** (e.g. `types/<type>.md`), each added by its own sub-issue.
- **A "Required tests" section** at the end of each spec file, next to the rules it verifies.
- Specs describe decisions, not code. They name existing code only to point at a convention to
  follow.

## Active specs

None.

When no feature is in progress, this list reads "None."

## Completed specs

Features whose specs were folded into the permanent docs, and where their definition lives now.

| Feature | Now defined in | Product decision |
|---------|----------------|------------------|
| Integrations (GitHub credentials) | [modules/integrations.md](modules/integrations.md) (encryption at rest: [security](modules/integrations/security.md)) | #295 |
| Standalone distribution | [standalone.md](standalone.md) (hub and page index: [install](standalone/install.md), [client](standalone/client.md), [config files](standalone/config-files.md), [inner stack](standalone/inner-stack.md), [release and caveats](standalone/release-and-caveats.md)); `README.md` "Run Kerghan standalone"; [environment-variables.md](environment-variables.md) "Standalone" (the stack and environment-variable contract, including the image variables `TENT_IMAGE`, `KERGHAN_IMAGE`, `LOGS_IMAGE`, `MYSQL_IMAGE` and `MYSQL_LEGACY_IMAGE` that [`/vault/.env`](standalone/inner-stack.md#vaultenv-and-image-pins) takes from the root `images` file (`KERGHAN_IMAGE` from the release's `darthjee/kerghan` digest): `repo:tag@sha256:<digest>` online, `repo:tag` offline; they are the documented exception to the fixed literals, as `kerghan.env` can [override them](standalone/inner-stack.md#overriding-an-image), running an unpinned image at the user's own responsibility); [architecture/infra/releases.md](architecture/infra/releases.md) (release jobs, Render image deploy); [folder-structure.md](folder-structure.md) | #336 |
| Default user | [modules/auth/default-user.md](modules/auth/default-user.md) (hub; pages: [configuration](modules/auth/default-user/configuration.md), [edit-blocking](modules/auth/default-user/edit-blocking.md), [automatic-login](modules/auth/default-user/automatic-login.md), [security](modules/auth/default-user/security.md); boot sync, edit blocking, automatic login, security); [backend/routes/auth.md](backend/routes/auth.md) (`status.json` automatic login, `409 DEFAULT_USER_MANAGED`); [environment-variables.md](environment-variables.md) section 1 (variables, boot validation) and section 5 (standalone); [standalone.md](standalone.md) (`auto-login`, `bind`, `update-env`, effective client IP); [product.md](product.md#default-user) | #366 |
| User approval (optional admin approval of new registrations) | [modules/auth/user-approval.md](modules/auth/user-approval.md) (status model, flag, exceptions, non-disclosure, admin review, frontend); [modules/auth.md](modules/auth.md) and [sessions](modules/auth/sessions.md) (session-lookup gate, `sid` claim, immediate revocation, `logged → denied`); [backend/routes/auth.md](backend/routes/auth.md) (status-aware auth endpoints, `USER_DENIED`); [environment-variables.md](environment-variables.md) (`KERGHAN_USER_APPROVAL_REQUIRED`); [product.md](product.md#user-approval) | #389 |
| Client config (`kerghan configure` / `kerghan wizard`) | [standalone/client-config.md](standalone/client-config.md) (shared writer, `configure`, `wizard`, security, required tests); [standalone.md](standalone.md) (hub); [standalone/client.md](standalone/client.md) (command list, `configure` and `wizard` summary); `README.md` "Run Kerghan standalone"; `standalone/config.example` | #402 |
| Client update (`kerghan update` / `restart-on-update`) | [standalone/client-update.md](standalone/client-update.md) (command, versions, setting, security, stable contracts, required tests); [standalone/client.md](standalone/client.md) (command list, `update` summary); [standalone/install.md](standalone/install.md#upgrading) (upgrading); `README.md` "Run Kerghan standalone" (upgrade, first upgrade); `standalone/install.sh` header (installer interface); `standalone/config.example` | #414 |
| Auto-complete (bash completion for the `kerghan` client: `kerghan completion bash` / `install.sh` setup) | [standalone/client-completion.md](standalone/client-completion.md) (command, what is completed, installer setup, security, stable contracts, testing, required tests); [standalone.md](standalone.md) (command list, `completion` summary, testing); [contributing.md](contributing.md) (sync rule); [standalone/client-update.md](standalone/client-update.md) (installer interface); `README.md` "Run Kerghan standalone"; `standalone/install.sh` header (`KERGHAN_COMPLETION`) | #424 |
| Repositories (a user's GitHub repositories, listed and added to Kerghan) | [modules/repositories.md](modules/repositories.md) (hub), [data-model](modules/repositories/data-model.md), [security](modules/repositories/security.md), [frontend](modules/repositories/frontend.md), [testing](modules/repositories/testing.md), [testing-coverage](modules/repositories/testing-coverage.md), [required-tests](modules/repositories/required-tests.md), [modules/repositories/sync.md](modules/repositories/sync.md), [modules/repositories/edge-cases.md](modules/repositories/edge-cases.md); [backend/routes/repositories.md](backend/routes/repositories.md) (hub; pages: [listing](backend/routes/repositories/listing.md), [identity-and-sync](backend/routes/repositories/identity-and-sync.md), [refresh-and-add](backend/routes/repositories/refresh-and-add.md), [errors-and-access](backend/routes/repositories/errors-and-access.md), [required-tests](backend/routes/repositories/required-tests.md)); [modules/integrations.md](modules/integrations.md) and [modules/integrations/github-service.md](modules/integrations/github-service.md) (`IntegrationsGithubService`, `integration.deleted`, `401 → invalid`); [modules/integrations/github-app.md](modules/integrations/github-app.md) (hub) and [credentials](modules/integrations/github-app/credentials.md) (installation-token cache); [modules/auth.md](modules/auth.md), [modules/auth/admin-and-events.md](modules/auth/admin-and-events.md) (`user.deleted`), [modules/auth/github-handle.md](modules/auth/github-handle.md), [modules/auth/default-user.md](modules/auth/default-user.md) and [backend/routes/auth.md](backend/routes/auth.md) (`github_handle`, `AccountHandleService`, `user.deleted`, narrowed `409 DEFAULT_USER_MANAGED`); [architecture/security.md](architecture/security.md) (GitHub credentials stay in the backend); [architecture/backend/error-responses.md](architecture/backend/error-responses.md) (`error.retryAfterSeconds`), [architecture/backend/testing.md](architecture/backend/testing.md) (DB-backed test tier, injected `Clock`); [architecture/infra/ci-jobs.md](architecture/infra/ci-jobs.md) (MySQL CI job); [environment-variables.md](environment-variables.md) (`KERGHAN_REPOSITORIES_*`); [product.md](product.md#repositories); [flow.md](flow.md) | #444 |
| Issues and Projects (projects, Kerghan issues, two-way sync with linked GitHub issues) | [modules/issues.md](modules/issues.md) (hub; pages: [data-model](modules/issues/data-model.md), [projects](modules/issues/projects.md), [github-link](modules/issues/github-link.md), [sync](modules/issues/sync.md), [security](modules/issues/security.md), [edge-cases](modules/issues/edge-cases.md), [frontend](modules/issues/frontend.md) and its [pages](modules/issues/frontend/decisions.md), [testing](modules/issues/testing.md), [required-tests](modules/issues/required-tests.md)); [backend/routes/issues.md](backend/routes/issues.md) (hub; pages: [projects](backend/routes/issues/projects.md), [issues](backend/routes/issues/issues.md), [github-link](backend/routes/issues/github-link.md), [errors-and-validation](backend/routes/issues/errors-and-validation.md)); [product.md](product.md#issues-and-projects); [architecture/security.md](architecture/security.md) (GitHub credentials stay in the backend, the narrowed fixed-operations rule); [environment-variables.md](environment-variables.md) (`KERGHAN_ISSUES_*`); [flow.md](flow.md) (step 7); [modules/repositories.md](modules/repositories.md) (the repository-removal rule) | #483 |
