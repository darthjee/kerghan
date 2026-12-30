# Infra — CI setup, scripts and migrations

How CI jobs are set up, validated and how production boots. Part of the [infra architecture hub](../infra.md).

## CI setup pattern (backend/frontend jobs)

`backend_tests`, `backend_checks`, `jasmine` and `frontend-checks` are four workflow entries of one
`yarn_project` job (parameters: `dir` — `backend` | `frontend`, `image`, `script`, `step_name`,
`upload_coverage`), each setting `name:` to the job name shown above. The job runs `checkout`,
the shared `setup_project` command, `npm run <script>`, and — when `upload_coverage` is true — the
best-effort Codacy upload.

`setup_project` (a top-level CircleCI `commands:` entry, also used by `backend_db_tests` with
`dir: backend` and by `upload_fe_files` with `dir: frontend`) takes `dir` and a required `image`
parameter (each caller passes the same string as its primary `docker` image). It copies the chosen
subdirectory to the workspace root and drops the other one, since the CI base images expect files
there, then restores `node_modules` from the CircleCI cache, runs `yarn install --frozen-lockfile`
and saves the cache. The cache key is `yarn-<dir>-<image>-<checksum of yarn.lock>`, a single key with
no prefix fallback, so a changed lockfile always starts from an empty `node_modules`. `yarn install`
always runs (a fast integrity check on a hit). Because of `--frozen-lockfile`, a `yarn.lock` that is
out of sync with `package.json` now fails CI.

```yaml
# dir: backend
rm frontend -rf; cp backend/* ./ -r; rm backend -rf

# dir: frontend
rm backend -rf; cp frontend/* ./ -r; rm frontend -rf
```

## Validating the CircleCI config locally

The `circleci` compose service (pinned `circleci/circleci-cli` image, `.circleci/` mounted
read-only) runs the CircleCI CLI without installing anything on the host:

```bash
docker-compose run --rm circleci config validate
docker-compose run --rm circleci config process .circleci/config.yml   # expanded jobs/workflows
```

## Scripts

| Script | Purpose |
|--------|---------|
| `scripts/deploy.sh` | Deploy a release tag to Render.com and wait for `live`: `deploy` (CI, uses `CIRCLE_TAG`), `force_deploy <tag>` (skips the latest-tag check); both check the thin Dockerfile's `FROM` tag, move the service branch to the tag and trigger a deploy. Also `watch`, `service_id` |
| `scripts/render.sh` | Render.com API helpers (sourced by `deploy.sh`) |
| `scripts/test/` | bats suite for `deploy.sh`/`render.sh` (stubbed `curl`), with a stubbed `docker` for the image bump scripts, `bin/image.sh` and the image release scripts, and for `release.sh` (real `git` against a local remote, stubbed `gh`), `bump_version.sh` and `bin/release_kerghan_assets.sh`, run by `scripts_tests`. `release.bats` and `bump_version.bats` also run on bash 3.2 (`docker-compose run --rm scripts_tests_bash32`, and a step of the `standalone_tests_bash32` job) |
| `scripts/release.sh` | One-command release (version bump, PR, CI wait, merge, tag, GitHub release), parts in `scripts/release/` — see [Releases](releases.md#scriptsreleasesh--cutting-a-release) |
| `scripts/bump_version.sh` | Bump the version string across the repo (works with BSD, GNU and BusyBox `sed`) |
| `scripts/bump_image.sh` | Pin, refresh, check or drift-check the external image pins of `images` — see [Image pins](#image-pins) |
| `scripts/bump_vault.sh` | Bump the Vault version pinned across the standalone distribution (the image pin through `bump_image.sh`) |
| `scripts/bump_tent.sh` | Bump the Tent pins (`<X.Y.Z>`) or verify every pin (`--check`) — see [Tent pin](#tent-pin) |
| `scripts/wake_navi.sh` / `scripts/warm_navi_cache.sh` | Navi cache-warmer scripts — not yet wired into CircleCI, see `docs/agents/cache-warmer.md` |
| `bin/release_kerghan.sh` | Multi-arch buildx release of `darthjee/kerghan` (`release` subcommand), used by `release-kerghan` |
| `bin/release_kerghan_standalone.sh` | Multi-arch release of `darthjee/kerghan-standalone` online and offline (`release` subcommand): saves per-arch inner tarballs, pushes `<tag>`/`<tag>-offline`, smoke-tests, then promotes `latest`/`latest-offline`. Used by `release-kerghan-standalone` |
| `bin/release_kerghan_assets.sh` | Publishes the `kerghan` client, `install.sh`, `config.example` and `SHA256SUMS` to the GitHub release of the tag (`release` subcommand), after checking the client and installer pin the tag. Used by `release-kerghan-assets` |
| `bin/image.sh` | Builds/pushes a `release-image` instance; `skip_if_not_tag`/`skip_if_unchanged` guards, `qemu`/`push` subcommands |
| `bin/deploy_frontend.sh` | SSH-based upload/release helpers used by `upload_proxy_files`, `upload_fe_files`, `upload_extension`, `copy_proxy_configuration`, `release` |

## Image pins

Every external container image Kerghan runs, builds on or ships is pinned as
`<repo>:<tag>@sha256:<digest>`, with the digest of the multi-arch index (of the manifest when the
tag has no index). Docker resolves the digest, so a re-push of a tag changes nothing here; the tag
stays for readability. This is a repository-wide convention: a new external image gets a line in
`images` and is only referenced with its digest.

Out of scope, so referenced by tag: the images this repository builds (`darthjee/*-base`,
`darthjee/kerghan`, `darthjee/dev_kerghan`, `kerghan-standalone`), the CircleCI-managed
`ubuntu-2204:current` and `cimg/base:stable`, and the development stack's `phpmyadmin/phpmyadmin`. The standalone phpMyAdmin is a different image,
pinned as the `phpmyadmin` key.

### The `images` file and its copies

The root `images` file, one `<key>=<repo>:<tag>@sha256:<digest>` line per image, is the single
source of truth, read like the `version` file (`grep '^<key>='`). A key exists per pin, so one
repository may have two (`mysql` / `mysql-legacy`, `circleci-node` / `circleci-node-executor`); two
keys never share a tag.

- **Readers** take the reference straight from the file, e.g. `bin/image.sh` (`scripts`, `node`,
  `circleci-node`, `binfmt`), the release scripts (`binfmt` and `buildkit` among others, see
  [releases.md](releases.md#qemu-and-the-buildx-builder)), the standalone Dockerfile,
  `.claude/scripts/check_proxy.sh` (`tent`) and `.claude/scripts/check_cache.sh` (`python`).
  `bin/image.sh` and the release scripts refuse a pin that is not `<repo>:<tag>@sha256:<digest>`.
- **Code copies** (compose files, `.circleci/config.yml`, `Dockerfile` `FROM` lines, scripts) hold
  the full `repo:tag@sha256:<digest>`.
- **Prose copies** (`docs/agents/`, `.claude/agents/`, `README.md`, `AGENTS.md`, and full-line
  comments in code files) hold `repo:tag` only.

```bash
scripts/bump_image.sh <key> <tag>  # resolve the tag, write the pin and every copy
scripts/bump_image.sh <key>        # re-resolve the current tag (accept an upstream rebuild)
scripts/bump_image.sh --check      # offline: verify the pins and every copy
scripts/bump_image.sh --drift      # list the pins whose tag now resolves to another digest
```

- Bumping and `--drift` need `docker` (buildx), `jq` and the network. They write nothing unless
  every step succeeds. Never type a digest by hand.
- **Multi-arch guard:** `tent`, `mysql`, `mysql-legacy`, `docker-cli`, `vault` and `phpmyadmin` ship in the
  standalone distribution, so a bump refuses a tag that is not an index with both `linux/amd64`
  and `linux/arm64`. The standalone release checks the pins again (`phpmyadmin` is required but
  not bundled in the offline variant).
- `<key>` may be a comma separated list (`tent,tent-test`) for images that move in lockstep.
- A bump rewrites the copies of the key's repository whose tag has the same shape as the old or
  new one; `latest` and suffixed tags are left alone. With two keys on one repository, only the
  copies of the bumped key's current tag move.
- To pin a new image, add a `<key>=<repo>:<tag>` line to `images` and run
  `scripts/bump_image.sh <key>`. Copies without a digest in the covered files get it when the tag
  matches; a reference with no tag has to be edited. The covered files are the `CODE_GLOBS` and
  `PROSE_GLOBS` of the script (plus every page under `docs/agents/` except `issues/`, `plans/`,
  `external/` and `architecture/security.md`): add a glob there when an image appears elsewhere.
- `--check` runs in the `scripts_tests` CircleCI job on every push, see
  [What `--check` detects](#what---check-detects).
  Locally: `docker-compose run --rm --entrypoint scripts/bump_image.sh scripts_tests --check`.
- Wrappers: `scripts/bump_tent.sh` (below) and `scripts/bump_vault.sh <X.Y.Z>`, which bumps the
  `vault` pin and then the Vault CLI version the standalone installer downloads.

### What `--check` detects

It never calls a registry. It fails on a malformed, duplicated or ambiguous line of `images` and on
a stale copy. In the code copies it also fails on:

- a pinned repository referenced without the digest of its pin. A tagged reference is seen
  anywhere. An untagged one (and a short name such as `bash` followed by a word that does not look
  like a tag) only where an image is expected: `image:`, `FROM`, `COPY --from=`,
  `RUN --mount=...,from=`, `*IMAGE*` variables and `docker run`/`pull`/`create`;
- a pinned repository spelled with a Docker Hub prefix (`docker.io/`, `index.docker.io/`,
  `registry-1.docker.io/`, `registry.hub.docker.com/`, `library/`), with or without a digest;
- a digest pinned reference to a repository with no line in `images`;
- an image with no line in `images` on an `image:` line (YAML files) or on a `FROM`,
  `COPY --from=` or `RUN --mount=...,from=` line (Dockerfiles, earlier stage names and `scratch`
  excepted), unless `ALLOWED_IMAGES` in the script lists it. That list holds the out-of-scope
  images above; add to it only an image deliberately left without a pin.

It does **not** see a new, unlisted image without a digest anywhere else (a `docker run` argument,
a variable, an `ARG` default, an image a tool pulls on its own), nor a repository name that comes
from a variable or a CircleCI parameter, nor a file outside the covered globs. Those rely on
review.

### Drift and security patches

A pinned digest keeps working when its tag moves, and official images (`mysql`, `bash`, `docker`,
`bats`, ...) are rebuilt under the same tag whenever their base OS is patched. So drift is routine,
not an incident:

- Pushes and PRs never fail on drift.
- The `image-drift` workflow runs `scripts/bump_image.sh --drift` on the weekly scheduled pipeline
  only. A red run is the report. The schedule itself is created in the CircleCI project settings
  (Triggers, a weekly scheduled pipeline on `main`); no parameter is needed. Any scheduled pipeline
  runs `image-drift` and nothing else.
- The job queries the registry anonymously: it uses no context, does no Docker Hub login and reads
  no credential. That is not isolation: CircleCI injects the project-level environment variables
  and SSH keys into every job, this one included.
- Bumping stays a deliberate change, reviewed like any other. Security patches of the pinned
  images only arrive through these bumps, at the maintainer's pace, with no SLA.
- Docker Hub rate limits anonymous pulls per IP: a run costs about one manifest request per pin.
- If a pinned digest disappears upstream, builds fail until the pin is bumped. Already released
  online standalone images can then no longer pull it; offline releases are unaffected.

What pinning does and does not protect against: see
[../security.md](../security.md#external-image-pinning).

### Tent pin

The `tent` and `tent-test` keys of `images` pin `darthjee/tent` and `darthjee/tent-test`, which
always move together. `bin/release_kerghan_standalone.sh`,
`dockerfiles/kerghan_standalone/Dockerfile` and `.claude/scripts/check_proxy.sh` read the file
directly. The other files hold copies:

```bash
scripts/bump_tent.sh <X.Y.Z>   # pins both keys at <X.Y.Z>, all or nothing, and rewrites every copy
scripts/bump_tent.sh --check   # same as scripts/bump_image.sh --check
```

- `docs/agents/architecture/security.md` is **not** rewritten by the scripts. It names the Tent
  version Kerghan's security assumptions were verified against: after every bump, recheck those
  assumptions and then update it by hand.
- The CircleCI pins decide the production Tent runtime (see
  [releases.md](releases.md#tent-version)).

## Migrations on production boot

`dockerfiles/release_kerghan/Dockerfile` sets `dockerfiles/release_kerghan/entrypoint.sh`
as its `ENTRYPOINT` (inherited by the thin Render Dockerfile). On container start, the entrypoint runs `yarn migration:run` first and,
because it's a `set -e` `/bin/sh` script, any migration failure aborts immediately with a
non-zero exit — `node dist/main.js` (invoked via `exec`, so it replaces the shell as PID 1) never
runs against a broken/partial schema. This applies only to the production image; the dev/test
containers (`kerghan_app`, `kerghan_tests`) and `make setup` are unchanged and still run
migrations manually.

This issue does not add automated migration-revert tooling. If a deploy that included a new
migration is rolled back, the newer migration's schema changes remain in the database — reverting
them requires manually running `yarn migration:revert` (e.g. via a one-off shell against the
running container, or a local connection using the deploy's `KERGHAN_MYSQL_*` values).

## No Navi warm-up job yet

Unlike Majora (`warm-up-cache`/`wake-navi`), Kerghan's `.circleci/config.yml` has no job that
pings or warms the Navi cache server after a release — see `docs/agents/cache-warmer.md` for the
current state and `docs/agents/issues/` for tracked work wiring it in.
