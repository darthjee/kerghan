# kerghan

A tool for monitoring github issues

[![Build Status](https://circleci.com/gh/darthjee/kerghan.svg?style=shield)](https://circleci.com/gh/darthjee/kerghan)
[![Codacy Badge](https://app.codacy.com/project/badge/Grade/fb47154bedbb42799e51d50f51f87054)](https://app.codacy.com/gh/darthjee/kerghan/dashboard?utm_source=gh&utm_medium=referral&utm_content=&utm_campaign=Badge_grade)
[![Codacy Badge](https://app.codacy.com/project/badge/Coverage/fb47154bedbb42799e51d50f51f87054)](https://app.codacy.com/gh/darthjee/kerghan/dashboard?utm_source=gh&utm_medium=referral&utm_content=&utm_campaign=Badge_coverage)

![kerghan](https://raw.githubusercontent.com/darthjee/kerghan/main/kerghan.png)

**Current Version:** [0.14.0](https://github.com/darthjee/kerghan/releases/tag/0.14.0)

**Next Release:** [0.14.1](https://github.com/darthjee/kerghan/compare/0.14.0...main)

## About

Kerghan is a GitHub issue monitoring/dashboard app. Users log in (a lightweight Kerghan account,
not GitHub OAuth) and choose which repos/orgs to monitor — that selection is the only thing the
backend persists. Issue data itself is fetched live, on demand, by the frontend calling GitHub's
public API directly, so the backend stays idle between visits (stored GitHub integrations exist,
but issue fetching does not use them yet). The driving use case is
label-based attention triage — surfacing which of a user's many tracked repos "need my
attention" in one place. See [docs/agents/flow.md](docs/agents/flow.md) for the full flow.

The application is structured as a NestJS backend and a React single-page application
frontend, served together through the [Tent](https://github.com/darthjee/tent) reverse proxy.

**Status:** the tracked-repo/label-rule data model — the core dashboard/analytics feature — is
still not built. What does exist:

- **Auth** — username/password login, JWT cookie + rotating refresh token, a
  device-authorization flow, account editing and password reset (with a mail module).
- **User approval** — optional approval of new registrations, with an admin review to approve
  or deny users.
- **Default user** — an optional environment-defined user with automatic login, aimed at the
  standalone distribution.
- **Integrations** — GitHub credentials (PAT, OAuth App, GitHub App), encrypted at rest, with
  key rotation.
- **Frontend** — a React app with the login/register/device-authorization modal, hash-based
  routing, and a full HTTP client layer.

See [docs/agents/product.md](docs/agents/product.md) for what's decided vs. still open.

## Technology Stack

### Backend

- **Node.js / NestJS** — Application framework
- **TypeORM** — ORM + migrations
- **MySQL** — Relational database
- **Yarn** — Package manager
- **Jest + `@swc/jest` + `supertest` + `@nestjs/testing`** — Test suite
- **ESLint** — Linting

### Frontend

- **React 19** — UI framework
- **Vite** — Build tool and dev server
- **Jasmine + c8** — Tests and coverage
- **ESLint** — Linting
- **Yarn** — Package manager

### Infrastructure

- **Docker & Docker Compose** — Containerisation and orchestration
- **[darthjee/tent](https://github.com/darthjee/tent)** — Reverse proxy (port 3000)
- **[darthjee/navi](https://github.com/darthjee/navi)** — Cache warmer

## Project Structure

```
kerghan/
├── backend/              # NestJS/TypeORM backend — auth, user approval, integrations, mail
├── frontend/             # React + Vite frontend — login modal + auth flow, dashboard views still to come
├── proxy/                # PHP proxy (darthjee/tent) configuration and extensions
├── dockerfiles/          # Dockerfiles for each service
├── docker_volumes/       # Bind-mounted volumes (static assets, proxy cache)
├── navi/                 # Navi cache-warmer configuration
├── standalone/           # Standalone distribution: inner stack, kerghan client, installer
├── bin/                  # Image build/push and release helpers
├── scripts/              # Deploy (Render), version and image bump, Navi cache-warming scripts
├── docs/                 # Project documentation
├── images                # Digest pins of every external container image
└── docker-compose.yml    # Full stack service definitions
```

## Run Kerghan standalone

Kerghan also ships as one container that runs the whole stack (MySQL, the backend and the
frontend), for self-hosting and local use. The `kerghan` client starts and manages it.

**Requirements:** Linux or macOS, and Docker with the [Sysbox](https://github.com/nestybox/sysbox)
runtime or `--privileged` containers allowed.

### Install

```bash
curl -fsSL https://github.com/darthjee/kerghan/releases/latest/download/install.sh | bash
```

This installs the `kerghan` client into `~/.local/bin` (set `KERGHAN_INSTALL_DIR` to change it,
`KERGHAN_VERSION` to pick a release), and the `vault` CLI it relies on when it is missing. It
never uses `sudo`. To verify the downloads against the release's `SHA256SUMS`, see
[docs/agents/standalone.md](docs/agents/standalone/install.md#verifying-the-release-assets).

#### Bash completion

The installer also sets up tab completion for `kerghan` in bash. It writes the completion file to
`${BASH_COMPLETION_USER_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/bash-completion}/completions/kerghan`
(by default `~/.local/share/bash-completion/completions/kerghan`), and refreshes it on every
`kerghan update`.

- **With the `bash-completion` package**, completion loads on its own on the first
  `kerghan <TAB>`.
- **Without it**, the installer prints a `source "<file>"` line to add to `~/.bashrc`, or you can
  add `eval "$(kerghan completion bash)"` there instead.
- **To opt out**, install with `KERGHAN_COMPLETION=false`
  (`curl -fsSL .../install.sh | KERGHAN_COMPLETION=false bash`). `kerghan update` does not pass
  it, so export it in your shell to keep the opt-out on updates.

See [docs/agents/standalone/client-completion.md](docs/agents/standalone/client-completion.md).

### Run

```bash
kerghan up              # starts Kerghan on http://127.0.0.1:3000
kerghan up -p 8080      # on another port
kerghan up --offline    # with the offline image
kerghan make-admin bob  # make the existing user "bob" an admin (use -- before a name starting with -)
```

To use Kerghan from other machines on your LAN, see
[Serving Kerghan over HTTPS on the LAN](docs/agents/standalone/https.md).

On macOS, ports 5000 and 7000 are taken by the AirPlay Receiver; `kerghan up` warns about it (see
[the caveat](docs/agents/standalone/release-and-caveats.md#caveats)).

phpMyAdmin is an optional database UI, off by default. Turn it on with
`kerghan up --phpmyadmin` for one run, or `kerghan configure phpmyadmin=true` (online variant only);
it is published on `http://127.0.0.1:3050` (`phpmyadmin-port`, `phpmyadmin-bind`), you log in as
`kerghan` with the MySQL password and `root` is refused. See
[phpMyAdmin](docs/agents/standalone/phpmyadmin.md) for how to use it safely.

The other commands are `kerghan down` (stop; data is kept), `kerghan logs [-f]`,
`kerghan status`, `kerghan diagnose` (check the instance end to end; run it and paste the output when
something looks wrong), `kerghan compose <args>` and `kerghan reset` (wipe all data, after a
confirmation). Run `kerghan help` for the full list.

### Upgrade

```bash
kerghan update          # to the latest release
kerghan update 0.9.1    # to a given release
```

`kerghan update` replaces the client and pulls the matching image in one go. A running instance
is then recreated on the new image (the data is kept, and the database migrations run on boot)
according to the `restart-on-update` setting: `ask` (the default) asks first, `always` restarts,
`never` leaves it running for a later `kerghan up`; `--restart` / `--no-restart` override it for
one run. A stopped instance is never started.

**First upgrade:** clients 0.8.2 and older have no `kerghan update`. Run the installer once more
by hand, then `kerghan up`, to reach the first version that has it; from then on,
`kerghan update` works.

**Downgrades:** `kerghan update <older version>` installs the older client (and pulls its image)
only after a warning and a confirmation (`--yes` to skip it), and never restarts the instance. An older image cannot be run
against data a newer one wrote, so `kerghan up` refuses to switch a running instance to an older
image. See
[docs/agents/standalone/client-update.md](docs/agents/standalone/client-update.md).

### Online and offline images

- `darthjee/kerghan-standalone:<version>` (online) pulls its inner images on the first start.
- `darthjee/kerghan-standalone:<version>-offline` ships them preloaded: use it on hosts without
  access to Docker Hub. It is larger and starts more slowly, and does not bundle phpMyAdmin.

The client picks the image for you. If you run the image with plain `docker run` instead, you
must pass `--privileged` (or the Sysbox runtime), the required secrets (`KERGHAN_SECRET_KEY`,
`KERGHAN_INTEGRATIONS_KEY`) and `FRONTEND_BASE_URL` yourself.

### Configuration (`~/.kerghan/`)

| File | Content |
|---|---|
| `~/.kerghan/config` | Optional client settings: `port`, `variant`, `runtime`, `stop-timeout`, `image-tag`, `auto-login`, `bind`, `restart-on-update`, `file-logs`, `log-dir`, `phpmyadmin`, `phpmyadmin-port`, `phpmyadmin-bind`. Copy `config.example` from the release assets to start. |
| `~/.kerghan/kerghan.env` | Secrets generated on the first `kerghan up`, plus any backend variables you add (see [Standalone variables](docs/agents/environment-variables/standalone.md)). |

Instead of editing the files by hand, use `kerghan configure` (scriptable: `kerghan configure`
lists every value, `kerghan configure port=8080` sets one) or `kerghan wizard` (interactive). Both
only write the files and print the command that applies the change. See
[docs/agents/standalone/client-config.md](docs/agents/standalone/client-config.md) (and
[docs/agents/standalone/client-update.md](docs/agents/standalone/client-update.md) for
`kerghan update` and `restart-on-update`, and
[docs/agents/standalone/client-completion.md](docs/agents/standalone/client-completion.md) for
bash completion).

### Caveats

See [Caveats](docs/agents/standalone/release-and-caveats.md#caveats) for the details of each one.

- **HTTPS:** plain HTTP login works on the default loopback bind (`127.0.0.1`), in every browser.
  On a LAN bind (`0.0.0.0` or a LAN IP), put a TLS reverse proxy in front and use an `https`
  `FRONTEND_BASE_URL`, otherwise login fails.
- **Logs:** the `tent` and `kerghan` logs are written to `~/.kerghan/logs` (set `log-dir` to move them, `file-logs=false` to turn them off). They survive `kerghan down` and `kerghan reset`; delete them with `rm -r ~/.kerghan/logs`.
- **Back up `~/.kerghan/kerghan.env`:** losing it logs everyone out and makes stored integration
  credentials unreadable.
- **MySQL password:** generated for a new installation (`KERGHAN_MYSQL_PASSWORD` in `kerghan.env`)
  and fixed when the data volume is created. An installation created before that still uses
  `kerghan` (publicly known) until `kerghan reset`: change it before opening
  [phpMyAdmin](docs/agents/standalone/phpmyadmin.md#using-it-safely) to a network.
- **Disk usage:** older inner images pile up after upgrades; prune them by hand.
- **No running downgrades** (an older image never runs against newer data; `kerghan update`
  never restarts on a downgrade and leaves the switch to you), and **one instance per host**.
- **Demo user:** standalone databases contain the `demo` user.

See [docs/agents/standalone.md](docs/agents/standalone.md) for the full reference.

## Development Setup

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and [Docker Compose](https://docs.docker.com/compose/install/) installed

### First Time Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/darthjee/kerghan.git
   cd kerghan
   ```

2. Create the `.env` file and run database migrations:
   ```bash
   make setup
   ```

3. Review and adjust `.env` values if needed.

### Running the Application

```bash
# Start the full stack (proxy + backend + frontend dev server)
make dev-up
```

The application will be available at:

- **Full stack (proxy):** <http://localhost:3000>
- **Backend API:** <http://localhost:3030>
- **Frontend dev server:** <http://localhost:3010>

### Development Shells

```bash
# Open a backend shell
make dev

# Open a test shell
make tests
```

### Running Tests

Backend, inside the backend shell (`make dev`) or test shell (`make tests`):
```bash
yarn test        # run Jest specs
yarn coverage    # generate coverage with Jest
yarn lint        # lint src/ (specs live alongside the source)
```

Frontend, inside a frontend shell (`docker-compose run kerghan_fe /bin/bash`):
```bash
yarn test        # run Jasmine specs
yarn coverage    # generate coverage with c8
yarn lint        # lint source and specs
```

## Documentation

Agent-facing documentation lives under [`docs/agents/`](docs/agents/) — start at
[`docs/agents/index.md`](docs/agents/index.md). Project instructions for AI agents live in
[`AGENTS.md`](AGENTS.md).
