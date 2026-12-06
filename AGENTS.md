# Project Instructions

_Last updated: 2026-12-06_

Kerghan is a GitHub issue monitoring/dashboard app. Users log into a lightweight Kerghan account
(username/password, a JWT `access_token` cookie, and a rotating refresh token — not GitHub OAuth;
users can store GitHub credentials as integrations — see [Specs](docs/agents/specs.md) — used by
the backend to list their repositories and to sync linked issues, not for fetching issues live), either directly or by approving
the login from an already-logged-in device via the device-authorization flow, and
choose which of their repos/orgs to monitor; the backend persists a per-user snapshot of the
repositories it lists (through an integration's credential or the public repositories of an
optional GitHub handle) and which of them the user added. Fetched GitHub issue data is read live, on demand, by the frontend calling GitHub's public API directly. Each user's own browser IP (Internet Protocol) address absorbs GitHub's unauthenticated rate limit instead of the backend's shared one, and that data is not persisted by default. Users can also create projects, each optionally connected to one added repository, holding Kerghan's own issues, which may be linked one to one to a GitHub issue. Kerghan persists those projects, issues and links and, for a linked issue only, a snapshot of its GitHub data. Background workers sync each linked pair both ways through the backend, with the project owner's integration credential (see [Specs](docs/agents/specs.md)). Opt-in persistence of fetched issues (for history/trends) is a future addition. The driving use case is label-based attention triage — surfacing which of a user's
many tracked repos "need my attention". See [Flow](docs/agents/flow.md) for the full
request/data flow and [Product Definitions](docs/agents/product.md) for what's decided vs. still
open.

## Stack

### Backend

- Node.js, ECMAScript (ES) Modules, TypeScript (strict), NestJS
- TypeORM (Object-Relational Mapping — ORM — library, with CLI migrations)
- MySQL 8
- Yarn (package manager)
- Jest + `@swc/jest` + `supertest` + `@nestjs/testing` (tests and coverage)
- ESLint (linting, flat config, `typescript-eslint`)

Only the Auth module exists so far — the tracked-repo/label-rule data model is still an open
product decision (see [Product Definitions](docs/agents/product.md)). See
[Backend Architecture](docs/agents/architecture/backend.md) for the module classification
(Core/Always-on/Lazy) and inter-module communication guidelines. A new module must follow them
unless its issue or plan explicitly documents why it deviates.

### Frontend

- React 19
- Vite (build tool)
- Jasmine + c8 (tests and coverage)
- ESLint (linting)
- Yarn (package manager)

Real auth UI exists (a route-independent login/register/device-authorization modal, hash-based
routing, and a `client/` HTTP layer — see
[Frontend Architecture](docs/agents/architecture/frontend.md)); the dashboard/analytics views
(issue volume, age, label breakdowns, "needs attention" lists) are still to come.

### Infrastructure

- Docker + Docker Compose
- Reverse proxy via `darthjee/tent`
- Cache warmer via `darthjee/navi-hey`

## Development

```bash
# Start the full stack (proxy + backend + frontend)
make dev-up

# Open a backend shell
make dev

# Open a test shell
make tests

# Run TypeORM migrations
make setup

# Build the standalone (Vault) image / run its smoke test (needs --privileged Docker)
make build-standalone
make standalone-smoke
```

Backend runs on port `3030`, frontend dev server on `3010`, full stack proxy on `3000`.

**Always run project commands through `docker-compose`.** Never install packages or invoke
tooling (`yarn`, `npm`, `php`, etc.) directly on the host machine. The only exception is when the
user explicitly allows running a specific command on the host — either in their message in the
current conversation, or through a standing user instruction (for example a user memory entry or
a `CLAUDE.md` override). The host may not even have the required runtime installed, and
dependencies must stay reproducible inside the project's containers. Examples:

```bash
docker-compose run --rm kerghan_fe yarn lint
docker-compose run --rm kerghan_tests yarn test
```

## Conventions

- All documentation and code comments must be written in **English**, with no exceptions — even
  when the user writes in another language.
- `docs/agents` describes the current state and never cites issue or PR numbers — see
  [Contributing](docs/agents/contributing.md#documentation).
- Backend code lives in `backend/`, frontend in `frontend/`.
- Backend source lives under `backend/src/`, one folder per module (e.g. `backend/src/auth/`),
  following the standard module structure (`<name>.module.ts`, `.controller.ts`, `.service.ts`,
  `dto/`, `entities/`, `events/`, `tests/`) — see
  [Backend Architecture](docs/agents/architecture/backend.md).
  TypeORM migrations live under `backend/src/database/migrations/`.
- Frontend JS/JSX lives under `frontend/assets/js/`, specs under `frontend/specs/`.
- Max 300 lines per file, max complexity 10 (both backend and frontend, ESLint-enforced).
- Keep backend controllers thin — business logic belongs in each module's service, not the
  controller, unless a change explicitly documents why an exception is warranted.
- The backend image family (`dev_kerghan` (dev), `kerghan` (production), `circleci_kerghan-base`,
  `production_kerghan-base`) is **not published to Docker Hub** — built locally / in CI only. Only the frontend/proxy
  (`vite_kerghan*`) images are published.
- Kerghan has a lightweight per-user account/login (not GitHub OAuth) — see
  [Flow](docs/agents/flow.md). Repository listing is read by the backend, inside the
  Integrations module, with an integration's credential or the GitHub handle's public listing;
  fetched issue data is still read by the browser, unauthenticated (public-repo only); a linked Kerghan issue is read and written by the backend, inside the Integrations module, with the project owner's credential. Per-user GitHub
  credentials may be stored only as integrations, exactly as
  defined by the integrations entry in [Specs](docs/agents/specs.md), which is the product
  decision; any other GitHub credential storage still needs an explicit product decision
  backing it.

## Documentation

All project documentation lives under [`docs/agents/`](docs/agents/):

| File | Contents |
|------|----------|
| [Index](docs/agents/index.md) | Link-only table of contents for `docs/agents/` — fetch this first to navigate the doc set. |
| [Summary](docs/agents/summary.md) | 2-4 line abstract of each doc under `docs/agents/`, to decide whether to open the full file. |
| [Folder Structure](docs/agents/folder-structure.md) | Top-level directory layout and the role of each folder. |
| [Flow](docs/agents/flow.md) | End-to-end request/data flow: login, repo selection, on-demand issue fetching. |
| [Architecture](docs/agents/architecture.md) | Hub page linking to per-area architecture pages (`proxy`, `frontend`, `infra`, `backend`) plus the cross-cutting modular-pattern page. |
| [Contributing](docs/agents/contributing.md) | Commit guidelines, PR standards, code organization, and refactoring rules. |
| [Product Definitions](docs/agents/product.md) | Stub — restates what's decided vs. still open about Kerghan's data model. Consult before planning any issue that introduces new entities. |
| [External Tooling](docs/agents/external.md) | Hub linking full usage guides for external, non-Kerghan-specific tools (Tent, Navi, navi-hey-client). |
| [Cache Warmer](docs/agents/cache-warmer.md) | Navi setup for warming the proxy cache after release (CI and local); used by the `cache` agent. |
| [Specs](docs/agents/specs.md) | Permanent hub for temporary feature specs (`docs/agents/specs/<feature>/`): lifecycle, conventions, and the active specs list. |
| [Plans](docs/agents/plans/) | Implementation plans for ongoing or upcoming features. |
| [Issues](docs/agents/issues/) | Detailed specs for open issues. |
| [Issue Enhancement](docs/agents/issue-enhancement.md) | Checklist of concerns used by `/enhance-issue` to flesh out vague issue ideas. |

### Issues (`docs/agents/issues/`)

Each file documents an issue in detail. Naming convention:

```
docs/agents/issues/<issue_id>_<issue_name>.md
```

### Plans (`docs/agents/plans/`)

Each plan is a directory named after the issue ID and topic, containing one or more related
files:

```
docs/agents/plans/<issue_id>_<topic>/<related_files>.md
```

### Specs (`docs/agents/specs/`)

Temporary feature specs: the agreed definition of a multi-issue feature that its implementation
sub-issues build against. Unlike issues and plans, a spec is not tied to one issue. Each feature
gets its own folder with a `README.md` index plus files split by concern:

```
docs/agents/specs/<feature>/README.md
docs/agents/specs/<feature>/<concern>.md
```

When the feature is done, its lasting content is folded into the permanent docs and the folder is
deleted. Every spec, active or completed, is listed in [`docs/agents/specs.md`](docs/agents/specs.md),
the permanent specs hub that defines this lifecycle and its conventions.

## Specialist agents

See `.claude/agents/` for the full roster (`architect`, `backend`, `infra`, `frontend`, `proxy`,
`cache`, `standalone`, `security`, `data-access`, `product-owner`).

## Commit Attribution

Commit co-author trailers follow arcanum's resolved `git.omit_model_coauthor` and `git.remove_coauthors` config (check them with `/arcanum-check-config`); this overrides Claude Code's own attribution reminder for every commit, including ones written by hand.
