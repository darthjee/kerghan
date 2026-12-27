# Folder Structure

## Project Root

| Path | Purpose |
|---|---|
| `backend/` | Node.js/NestJS app, TypeScript + TypeORM/MySQL (the Auth, Mail, Integrations, Repositories and Workers modules exist — the label-rule data model is still open, see `docs/agents/product.md`) |
| `frontend/` | React 19 + Vite app — dashboard/analytics UI; the login modal, device-authorization flow, hash routing, and `client/` HTTP layer already exist, the dashboard/analytics views themselves don't yet |
| `proxy/` | PHP Tent proxy config (`dev_configuration/`, `prod_configuration/`, `extension/`) |
| `dockerfiles/` | `base/` (one shared Dockerfile for all four `*-base` images) plus one directory per leaf image, including `kerghan_standalone/` |
| `standalone/` | Vault-based standalone distribution: inner compose stack, Tent standalone configuration, `kerghan` client, installer, `config.example`, smoke test — see `docs/agents/standalone.md` |
| `docker_volumes/` | Bind-mount targets for local dev (gitignored contents) |
| `docs/agents/` | Agent-facing documentation, hub + per-topic pages (this directory) |
| `bin/` | Language-agnostic CI shell scripts (`image.sh`, `deploy_frontend.sh`, `release_kerghan.sh`, `release_kerghan_standalone.sh`, `release_kerghan_assets.sh`) |
| `scripts/` | Release shell scripts (`release.sh`, with its parts in `scripts/release/`, `bump_version.sh`, `bump_image.sh`, `bump_vault.sh`, `bump_tent.sh`, `deploy.sh`, `render.sh`, `wake_navi.sh`, `warm_navi_cache.sh`) and their bats suite (`scripts/test/`, which also covers `bin/image.sh` and the release scripts of `bin/`) |
| `.circleci/` | CI pipeline config (validate with `docker-compose run --rm circleci config validate`) |
| `.claude/agents/` | Specialist AI agent definitions |
| `.github/` | Commit/PR templates + `copilot-instructions.md` |
| `navi/` | Navi cache-warmer config |
| `Makefile` | Dev command interface |
| `docker-compose.yml` | Full stack service definitions (includes a `circleci` service running the CircleCI CLI to validate `.circleci/config.yml`) |
| `version` | Version registry of the base images this repository builds |
| `images` | Digest pins of every external container image, synced and checked by `scripts/bump_image.sh` (see `docs/agents/architecture/infra/ci-setup.md`) |
| `.env.dev.sample`, `.env`, `.env.prod` | Environment variable files |
| `.codacy.yml`, `.gitguardian.yaml`, `.trivyignore` | Static analysis / secret-scanning / vulnerability-scan config |

## `backend/` — Backend

| Subdirectory / File | Description |
|---|---|
| `src/main.ts` | Nest app bootstrap (cookie-parser, global `ValidationPipe`, `PORT`) |
| `src/app.module.ts` | Root module — see `docs/agents/architecture/backend.md` |
| `src/core/` | Core layer: JWT Guard, `@Public()` decorator, CacheToken service, `LazyModuleLoader` wrapper, `tests/` |
| `src/database/` | TypeORM `DataSource` config + `migrations/` (`<timestamp>-<module>-<action>.ts`) |
| `src/health/` | Public probes `GET /health.json` (identity and liveness) and `GET /ready.json` (readiness) — see `docs/agents/architecture/backend/request-pipeline.md` |
| `src/auth/` | Auth module — see `docs/agents/modules/auth.md` |
| `src/mail/` | Mail module — always-on, no routes/entities; filesystem email templates live under `mail/templates/` — see `docs/agents/modules/mail.md` |
| `src/integrations/` | Integrations module — labelled, encrypted GitHub credentials and the exported `IntegrationsGithubService` — see `docs/agents/modules/integrations.md` |
| `src/workers/` | Workers module — always-on, no routes/entities; the in-process background worker pool (`deku-swarm`) and the exported `WorkersService` — see `docs/agents/modules/workers.md` |
| `src/repositories/` | Repositories module — the per-user repository listing, sync engine and routes — see `docs/agents/modules/repositories.md` |
| `dist/` | Compiled build output (gitignored) |
| `nest-cli.json`, `tsconfig.json`, `tsconfig.build.json`, `jest.config.ts`, `jest.db.config.ts`, `jest.base.cjs`/`jest.base.d.cts`, `package.json`, `eslint.config.mjs` | Tooling config |

## `frontend/` — Frontend

| Subdirectory / File | Description |
|---|---|
| `assets/js/` | React source code — `App.jsx`/`main.jsx` entry, `components/` (login modal, header, resource pages), `client/` (HTTP layer), `utils/routing/` (hash router), `utils/polling/` (device-authorization poller), `utils/validation/` (shared form validators) |
| `specs/` | Jasmine test files, mirrors `assets/js/`; `specs/support/jsx-loader.mjs` runs JSX under Node |
| `index.html` | Vite HTML entry point |
| `vite.config.js`, `eslint.config.mjs`, `package.json` | Tooling config |

## `proxy/` — Tent Proxy

| Subdirectory / File | Description |
|---|---|
| `dev_configuration/` | Dev routing config: `configure.php`, `locals.php`, `rules/frontend.php` (the other rules are loaded from `prod_configuration/rules/`) |
| `prod_configuration/` | Prod routing rules: `configure.php`, host-specific vars via `locals.php.sample`, and the canonical `rules/{frontend,probes,backend,redirects}.php`, shared with dev and standalone |
| `extension/lib/` | Custom PHP middleware (`CacheControlMiddleware`, `CanonicalHostHeaderMiddleware`, `SetClientIpMiddleware`, `TestHeaderMiddleware`) + `cache/DomainHash.php` — trimmed to backend-agnostic classes only, no upload/admin-staff code |
| `extension/tests/` | PHPUnit tests, mirrors `extension/lib/` |

## `standalone/` — Standalone Distribution

Owned by the `standalone` agent. See [standalone.md](standalone.md) for how the pieces fit.

| Subdirectory / File | Description |
|---|---|
| `vault/docker-compose.yml` | The inner compose stack (`mysql`, `kerghan`, `tent`, `logs` and the optional `phpmyadmin`) and the backend's environment allowlist; copied to `/vault` in the image |
| `vault/tent/configuration/` | Tent standalone configuration (`configure.php`, `locals.php`); the image build copies its `rules/` from `proxy/prod_configuration/rules/` |
| `vault/tent/static/`, `vault/tent/extension/`, `vault/.env` | Written by the image build (built frontend, Tent extension from `proxy/extension/`, the pinned `TENT_IMAGE`/`KERGHAN_IMAGE`/`LOGS_IMAGE`/`MYSQL_IMAGE`/`MYSQL_LEGACY_IMAGE`/`PHPMYADMIN_IMAGE`); git-ignored |
| `vault/phpmyadmin/kerghan.php` | phpMyAdmin configuration mounted into the optional `phpmyadmin` service: refuses the MySQL `root` account |
| `bin/kerghan` | The `kerghan` client CLI (wraps the `vault` CLI) |
| `install.sh` | The client installer, shipped as a release asset |
| `config.example` | Commented example of `~/.kerghan/config`, shipped as a release asset |
| `scripts/smoke_test.sh` | Boots the image and checks it (`make standalone-smoke`, and the release job) |
| `test/` | bats suite for the client and installer (`*.bats`, `helpers/`, command `stubs/`) |
| `images/<arch>/` | `docker save` tarballs for the offline variant, written by `bin/release_kerghan_standalone.sh`; git-ignored |

## `docker_volumes/` — Mounted Volumes

| Subdirectory | Description |
|---|---|
| `mysql_data/` | MySQL data persistence |
| `node_modules/` | Frontend deps cache |
| `static/` | Frontend build output, served by the proxy |
| `proxy_cache/` | Tent's HTTP response cache |

## `.claude/agents/` — Claude Code Configuration

| File | Description |
|---|---|
| `architect.md` | Cross-cutting coordinator |
| `backend.md` | NestJS/TypeORM/Jest/ESLint |
| `infra.md` | docker-compose, Dockerfiles, CI, deploy scripts, Makefile |
| `frontend.md` | React/Vite/Jasmine/ESLint |
| `proxy.md` | Tent PHP proxy config + extension |
| `cache.md` | Navi cache-warmer config |
| `security.md` | Read-only security reviewer |
| `data-access.md` | Read-only access-control reviewer |
| `product-owner.md` | Read-only product-definitions reference |
| `standalone.md` | Vault-based standalone distribution (`standalone/`, `dockerfiles/kerghan_standalone/`) |

## `docs/agents/` — Documentation

| Subdirectory / File | Description |
|---|---|
| `architecture/` | Per-area architecture pages (`proxy.md`, `frontend.md`, `backend.md` (hub; pages under `architecture/backend/`), `modular-pattern.md`, `infra.md` (hub; pages under `architecture/infra/`)) |
| `modules/` | Per-backend-module documentation (routes, entities, events) — `auth.md`, `mail.md`, `integrations.md`, `repositories.md` and `workers.md` |
| `standalone/` | Sub-docs of `standalone.md` — `install.md`, `client.md`, `config-files.md`, `inner-stack.md` and `release-and-caveats.md` (the split-out reference sections), `client-config.md` (`kerghan configure` / `kerghan wizard` hub, with pages in `client-config/`), `client-update.md` (`kerghan update` / `restart-on-update` reference) and `client-completion.md` (bash completion reference) |
| `environment-variables/` | Sub-docs of `environment-variables.md` — `backend.md`, `backend-setup.md`, `key-rotation.md`, `proxy-navi-circleci.md` and `standalone.md` |
| `plans/` | Implementation plans, one directory per issue |
| `issues/` | Detailed specs for open issues, one file per issue |
| `index.md`, `summary.md`, `folder-structure.md`, `flow.md`, `architecture.md`, `contributing.md`, `cache-warmer.md`, `product.md`, `issue-enhancement.md`, `environment-variables.md`, `standalone.md` | Top-level reference docs |

## `dockerfiles/` — Service Images

The four `*-base` images (`kerghan-base`, `vite_kerghan-base`, `production_kerghan-base`,
`circleci_kerghan-base`) are all built from the single parameterised `dockerfiles/base/Dockerfile`:
one named target per image (`docker build --target <image>`), with the per-image build args
(base image, user, directories, rsync version pattern, ...) defined in the `build_args` function of
`bin/image.sh`. The leaf images keep their own
directory under `dockerfiles/`, each `FROM` its published base image; the folder names differ from
the image tags: `dockerfiles/kerghan/` builds `dev_kerghan`, `dockerfiles/release_kerghan/`
builds `kerghan` (production, published by `release-kerghan`) and `dockerfiles/vite_kerghan/`
builds `vite_kerghan`. `dockerfiles/production_kerghan/` holds only the thin Dockerfile Render
builds (`FROM darthjee/kerghan:<version>`, pinned by `scripts/bump_version.sh`).
`dockerfiles/kerghan_standalone/` builds `kerghan-standalone` (targets `standalone` and
`standalone-offline`, with its own `Dockerfile.dockerignore`; see `docs/agents/standalone.md`).
`dockerfiles/scripts_tests/` builds the local `kerghan_scripts_tests` image (bats + git + jq) for
the `scripts_tests` compose service, and `dockerfiles/bats_bash32/` the bash 3.2 image of the
`standalone_tests_bash32` and `scripts_tests_bash32` services. See `ls dockerfiles/` for
the current list. The backend image family (`kerghan-base`,
`circleci_kerghan-base`, `production_kerghan-base`) is built but not published to Docker Hub —
see `docs/agents/architecture/infra.md` for the CircleCI `release-image` jobs that publish each
image family (and which ones actually push to Docker Hub).
