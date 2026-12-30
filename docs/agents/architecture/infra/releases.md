# Infra — Releases

Release jobs, deploys and image base selection. Part of the [infra architecture hub](../infra.md).

## `scripts/release.sh` — cutting a release

```
scripts/release.sh X.Y.Z [--yes] [--dry-run]
scripts/release.sh --yes|--dry-run
scripts/release.sh [--help]
```

With no arguments it only prints the usage and exits `0`, calling neither `git` nor `gh`.

It runs on the host and needs only a shell (bash 3.2 or newer), `git` and an authenticated `gh`,
using the user's own authentication: no token is read or stored. It never deploys or publishes by
itself: it pushes the tag, and CircleCI does the rest.

| Argument | Meaning |
|----------|---------|
| `X.Y.Z` | Version to release, higher than the latest tag. When omitted and `--yes` or `--dry-run` is given: the README "Next Release" on `origin/main` |
| `--yes` | Skips both confirmations, **including the tag, which deploys and publishes** |
| `--dry-run` | Stops after the local commit: no push, PR, merge, tag or release. The `release/X.Y.Z` branch stays; delete it (`git branch -D release/X.Y.Z`) before the next run |
| `--help` | Prints the usage |

The flow:

1. **Preflight.** `gh` is authenticated, the tree is clean (untracked files count) and
   `git fetch --prune --tags origin` works.
2. **Branch.** Checks the version, stops on a leftover `release/X.Y.Z` branch (local or remote) or
   open PR, and creates the branch from `origin/main`.
3. **Bump.** Runs `scripts/bump_version.sh X.Y.Z` and commits.
4. **PR.** Pushes and opens it.
5. **CI on the PR.** The `test` check run must succeed, and every other check and status must be
   finished and passing.
6. **Confirm and squash merge**, pinned to the head seen green (`--match-head-commit`).
7. **CI on the merge commit** in `main`, with the same rule.
8. **Confirm and tag** that commit as `X.Y.Z` and push the tag. An existing tag is never moved; one
   already on that commit is skipped.
9. **GitHub release**, with generated notes and `--latest=false` (see
   [`release-kerghan-assets`](#release-kerghan-assets--client-assets-on-the-github-release)). An
   existing release is left as it is.

No confirmation input means "no". A failed `gh` query is retried and never read as green. Each
wait polls every 30 s and times out after 30 min (`RELEASE_POLL_INTERVAL` and
`RELEASE_POLL_TIMEOUT`, in seconds, override them for the tests). On exit, success or failure, the
original checkout is restored. The script does not wait for the tag pipeline.

| Exit code | Meaning |
|-----------|---------|
| `0` | Released, or dry run done |
| `1` | General failure, including a refused confirmation |
| `2` | Bad arguments, or a version not higher than the latest tag |
| `3` | CI failed, on the PR or on the merge commit |
| `4` | The PR has merge conflicts |
| `5` | The PR cannot be merged (or was closed), or a wait timed out |

The parts live in `scripts/release/`: `args.sh`, `preflight.sh`, `branch.sh`, `pr.sh`,
`checks.sh` (pure, no `gh` call), `merge.sh`, `main_ci.sh`, `tags.sh` and `github_release.sh`.

### `scripts/bump_version.sh` — writing the version

```
scripts/bump_version.sh X.Y.Z
```

The version is required: with no arguments it only prints the usage and changes nothing. It writes
`X.Y.Z` into the README (Current Version, and `X.Y.Z+1` as Next Release), both `package.json`
files, and, when they exist, `standalone/bin/kerghan`, `standalone/install.sh` and
`dockerfiles/production_kerghan/Dockerfile`. Before writing anything it checks that every one of
those files holds each line it rewrites; otherwise it names them, exits `1` and changes nothing.
Running it twice with the same version leaves the same result as running it once.

### When a run stops halfway

There is deliberately no resume step: running the script again never continues a stopped release,
and never duplicates one (it stops on the leftover branch or open PR, or on a version not higher
than the latest tag). On failure
it prints the reason, the PR URL and the manual steps left. Either finish by hand from the step it
stopped at (below), or start over while nothing is merged: close the PR, then delete the branch
(`git branch -D release/X.Y.Z` and `git push origin --delete release/X.Y.Z`).

### Releasing by hand

For when the script cannot be used:

1. `git fetch --prune --tags origin && git checkout -b release/X.Y.Z origin/main`.
2. `scripts/bump_version.sh X.Y.Z`, commit, push and open a PR into `main`. The version must be
   higher than the latest tag, or the `latest` Docker tags move backwards.
3. Wait for all checks to pass, squash merge, and wait for CI on the merge commit in `main`.
4. `git fetch origin && git tag X.Y.Z <merge commit> && git push origin refs/tags/X.Y.Z`. This
   deploys and publishes.
5. `gh release create X.Y.Z --verify-tag --title X.Y.Z --generate-notes --latest=false`. **Always
   pass `--latest=false`**: `release-kerghan-assets` marks the release latest once its assets are
   uploaded, and a release marked latest without them breaks the installer.

## `release-kerghan` — the production image on Docker Hub

`release-kerghan` runs `bin/release_kerghan.sh release` on semver tags. The script fails if
`CIRCLE_TAG` is empty, reads `production_kerghan-base=<ver>` from the `version` file,
[sets up QEMU and the builder](#qemu-and-the-buildx-builder), logs in with
`DOCKER_HUB_USERNAME`/`DOCKER_HUB_PASSWORD`, and runs one
`docker buildx build --platform linux/amd64,linux/arm64 --build-arg BASE_VERSION=<ver> --push`
tagged `$DOCKER_ID_USER/kerghan:<CIRCLE_TAG>` and `:latest`. It then prints
`docker buildx imagetools inspect` so the log shows both platforms. There is no skip-if-unchanged
guard: every release tag publishes the image.

The push records the multi-arch index digest it produced (buildx `--metadata-file`,
`containerimage.digest`), and the script writes it to `release/kerghan-digest`, then prints
it:

```
kerghan=sha256:<index digest of darthjee/kerghan:<CIRCLE_TAG>>
```

A push without a valid digest fails the release. The file is git-ignored (`release/`) and never
committed; the job persists it to the CircleCI workspace for `release-kerghan-standalone`.

### QEMU and the buildx builder

Both release scripts (`bin/release_kerghan.sh` and `bin/release_kerghan_standalone.sh`) use two
images that run `--privileged`, taken from the root [`images`](ci-setup.md#image-pins) file:

| Key | Image | Used by |
|-----|-------|---------|
| `binfmt` | `tonistiigi/binfmt` | `docker run --privileged --rm <pin> --install all`, which registers the QEMU emulators |
| `buildkit` | `moby/buildkit` | `docker buildx create --use --driver docker-container --driver-opt "image=<pin>"`, the BuildKit daemon that builds and pushes the release |

The `docker-container` driver is needed because the default `docker` driver cannot push
multi-platform images. Without `--driver-opt image=` it pulls a floating BuildKit tag, so every
builder the scripts create passes the pin. A missing, empty or non
`<repo>:<tag>@sha256:<digest>` `binfmt` or `buildkit` entry stops the release before any Docker
command. `bin/image.sh` applies the same check to the pins it reads.

Unlike the `*-base` images, `darthjee/kerghan` is a **multi-arch manifest**: one tag serves both
amd64 and arm64, with no `-arm64` suffix. It is versioned by the **git tag**, not by the `version`
file (the `version` file only pins its base image).

It requires the five test/lint jobs and `release-production_kerghan-base(-arm64)`, so the pinned
base tags exist before the build. `release-kerghan-standalone` requires it, because the
standalone image ships `darthjee/kerghan:<tag>`, pinned to the digest this job recorded.
`build-and-release` requires it too, because Render's thin Dockerfile is `FROM` that tag.

## Render deploy

The Render `kerghan` service is Git-backed: it builds `./dockerfiles/production_kerghan/Dockerfile`
(context `.`) from its configured branch. That Dockerfile is thin — a comment and the single
line `FROM darthjee/kerghan:<version>` — so production runs exactly the image `release-kerghan`
published, and `ENTRYPOINT` (migrations, see "Migrations on production boot") is inherited.
`scripts/bump_version.sh` rewrites that `FROM` tag along with the other release pins. Render never
runs the standalone (Vault) image.

On a semver tag, `build-and-release` runs `scripts/deploy.sh deploy`, which:

1. skips the deploy unless HEAD is the latest tag (`checkLastVersion`);
2. checks that the thin Dockerfile's `FROM darthjee/kerghan:<x>` tag equals `CIRCLE_TAG`, failing
   (before any Render API call) on an empty tag, a missing `FROM` line or a mismatch
   (`dockerfile version mismatch: ... (run scripts/bump_version.sh)`);
3. looks up the service id by `RENDER_SERVICE_NAME` (default `kerghan`);
4. moves the service branch to the tag (`PATCH /v1/services/{id}` with `{"branch": "<CIRCLE_TAG>"}`);
5. triggers a deploy (`POST /v1/services/{id}/deploys`, no body); the deploy fails if either
   request is rejected or the POST returns no deploy id;
6. polls `watch_deployment` on that deploy id until it is `live`, exiting non-zero on
   `build_failed`, `update_failed`, `pre_deploy_failed`, `canceled`, `deactivated`, or a timeout.

The branch PATCH may itself trigger an auto-deploy; CI watches the deploy id returned by its own
POST, so that is harmless. There is no rollback command. No Render dashboard change is needed: the
service id, Dockerfile path and `kerghan.onrender.com` hostname stay the same. The production
database is external to the service, so no data moves.

## `release-kerghan-standalone` — the standalone image on Docker Hub

`release-kerghan-standalone` runs `bin/release_kerghan_standalone.sh release` on semver
tags, after `release-kerghan`. What the image contains is described in
[../standalone.md](../../standalone.md). It uses the same Docker Hub env vars (`DOCKER_ID_USER`,
`DOCKER_HUB_USERNAME`, `DOCKER_HUB_PASSWORD`) and the same
[QEMU and builder setup](#qemu-and-the-buildx-builder).
It publishes four tags of `$DOCKER_ID_USER/kerghan-standalone`, all multi-arch manifests
(amd64 + arm64):

| Tag | Dockerfile target | Contents |
|-----|-------------------|----------|
| `<tag>` | `standalone` | Online: pulls the inner images on first boot |
| `<tag>-offline` | `standalone-offline` | Offline: inner images preloaded from tarballs |
| `latest` | — | Points at `<tag>` |
| `latest-offline` | — | Points at `<tag>-offline` |

Both targets come from `dockerfiles/kerghan_standalone/Dockerfile`, built with
`KERGHAN_VERSION=<tag>` and `KERGHAN_DIGEST=<digest>`, the index digest of
`darthjee/kerghan:<tag>`. The job attaches the CircleCI workspace, and the script reads that digest
from the `kerghan=` line of `release/kerghan-digest`, written by
[`release-kerghan`](#release-kerghan--the-production-image-on-docker-hub). A missing file,
or a value that is not a single `sha256:<64 hex>`, stops the release before any Docker command. The
build arg is optional in the Dockerfile (a local build without it is unpinned), but the release
always sets it. The script runs in this order:

1. **Save the inner images.** The external references come from the root
   [`images`](ci-setup.md#image-pins) file (a missing, empty or digest-less `tent`, `mysql`,
   `mysql-legacy`, `docker-cli`, `binfmt`, `buildkit` or `phpmyadmin` entry stops the release before any Docker
   command). `darthjee/kerghan`, which this repository builds, has no entry there: its reference is
   `darthjee/kerghan:<tag>@<digest>`, with the recorded digest. For each architecture (amd64, then
   arm64) it clears `standalone/images/<arch>/`, then pulls each image by its `linux/<arch>`
   manifest digest and `docker save`s `darthjee/kerghan:<tag>`, the `mysql` pin, the `tent` pin
   (see [Tent version](#tent-version)), the `mysql-legacy` pin (only for the
   [MySQL 9.3 to 8.4.11 migration](../../standalone/inner-stack.md#mysql-93-to-8411-migration)), and the
   `docker-cli` pin (the log collector), as `kerghan.tar`, `mysql.tar`, `tent.tar`,
   `mysql-legacy.tar` and `docker-cli.tar`. The `phpmyadmin` pin (the optional database UI) is
   required but never saved: only the online variant runs it, and the offline one has no such
   tarball. The digest comes from `docker buildx imagetools inspect`
   on the full pinned reference (the matching entry of that index, even if the tag has moved
   upstream). Before saving each image, `require_platform_manifest` fails the release, naming the
   image and the architecture, when the pin has no `linux/<arch>` manifest or is a
   single-platform manifest; a reference that cannot be inspected at all fails with the inspect
   error instead. The pulled `repo@digest` is re-tagged to the plain `repo:tag` (what the offline
   `/vault/.env` references), checked with `docker image inspect` (the job fails if the
   architecture does not match) and saved. Pulling by digest is needed because the containerd image store keeps multi-platform
   images under one tag: a pull by tag with `--platform` adds to the local image, and an inspect
   then reports the host architecture (amd64). Each architecture is saved before the next one is
   pulled. The job logs `docker version` and the storage driver so the image store in use shows in
   the CI log. The offline stage copies
   `standalone/images/${TARGETARCH:-amd64}/`, so each platform gets its own tarballs. The folder is
   git-ignored.
2. **Build and push** `<tag>` and `<tag>-offline`. The offline build reuses the cached frontend and
   online layers. Each push records the multi-arch index digest it produced (buildx
   `--metadata-file`, `containerimage.digest`), and the script writes both to
   `release/standalone-digests`:

   ```
   online=sha256:<index digest of <tag>>
   offline=sha256:<index digest of <tag>-offline>
   ```

   A push without a valid digest fails the release. The file is git-ignored (`release/`) and
   never committed; the job persists it to the CircleCI workspace for `release-kerghan-assets`.
3. **Smoke test** the published offline image on the amd64 machine, with `SKIP_BUILD=true` and
   `SMOKE_EXPECT_OFFLINE=true` (`standalone/scripts/smoke_test.sh`). It pulls and runs
   `<tag>-offline@<offline digest>`, so the image the smoke test passes is exactly the one the
   released client pins. The arm64 image is checked by hand.
4. **Promote** `latest` and `latest-offline` with `docker buildx imagetools create`, then
   `imagetools inspect` all four tags so the log shows both platforms.

The versioned tags are pushed before the smoke test, because a multi-arch manifest must be
pushed before it can be pulled. If the smoke test fails, `<tag>` and `<tag>-offline` stay
published and `latest` / `latest-offline` are not moved.

### Tent version

The `tent` and `tent-test` keys of the root [`images`](ci-setup.md#image-pins) file are the single
source of truth for `darthjee/tent` and `darthjee/tent-test`. The release script and the
standalone Dockerfile read the file directly, so neither holds a literal Tent version.

Tent is published as one multi-arch tag for amd64 and arm64: the release saves that same pin once
per architecture, each time from that platform's digest, under the multi-arch guard described in
the release steps above.

CircleCI executor images, `docker-compose.yml` and some docs cannot read a file, so they hold
copies of the pin, written by [`scripts/bump_tent.sh`](ci-setup.md#tent-pin). The
`upload_proxy_files` job copies the Tent runtime out of its own job image to the production host,
so a bump also reaches the live proxy on the next release tag.

## `release-kerghan-assets` — client assets on the GitHub release

`release-kerghan-assets` runs `bin/release_kerghan_assets.sh release` on semver tags, after
`release-kerghan-standalone`, so the image the client pins is already published when the client
ships. It runs on `cimg/base:stable` and installs `gh` from the pinned release tarball
(`GH_VERSION`), checked against `GH_SHA256` before it is extracted. `gh` authenticates with the
`GITHUB_TOKEN` project variable (see `docs/agents/environment-variables.md`).

The script:

1. Fails when `CIRCLE_TAG` or `GITHUB_TOKEN` is empty, and when `standalone/bin/kerghan` or
   `standalone/install.sh` does not pin `KERGHAN_VERSION="<tag>"` (both are stamped by
   `scripts/bump_version.sh`), so a release never ships a client that runs another image version.
2. Reads `release/standalone-digests` from the attached workspace and fails when the file is
   missing, or when its `online=` or `offline=` line is missing, duplicated or not
   `sha256:<64 hex>`. It also fails unless `standalone/bin/kerghan` holds the empty
   `KERGHAN_IMAGE_DIGEST=""` and `KERGHAN_IMAGE_DIGEST_OFFLINE=""` lines exactly once each.
3. Stages the assets, stamps the two digests into the **staged copy** of the client (never
   `standalone/bin/kerghan` itself, which stays unstamped in the repository), checks that the
   staged client carries both well-formed digest lines (an unstamped client is never shipped), and
   only then writes `SHA256SUMS` (bare basenames, checked right away), so the checksum covers the
   stamped client:

   | Asset | Source |
   |-------|--------|
   | `kerghan` | `standalone/bin/kerghan`, pinned to the tag's image and stamped with its index digests |
   | `install.sh` | `standalone/install.sh` |
   | `config.example` | `standalone/config.example` |
   | `SHA256SUMS` | SHA-256 of the three files above |

4. Creates the GitHub release of the tag when it does not exist yet (`gh release create
   --verify-tag --latest=false`; a release created concurrently is fine).
5. Uploads the assets with `gh release upload --clobber`, so a rerun replaces them.
6. Marks the release latest (`gh release edit <tag> --latest`), only when the tag is the highest
   `X.Y.Z` tag of the remote (`git ls-remote --tags`, compared numerically). An older tag is left
   unmarked; when the tags cannot be read, the job fails.

A release is never marked latest before its assets exist, whoever creates it
([`scripts/release.sh`](#scriptsreleasesh--cutting-a-release) and manual releases use
`--latest=false` too), because the installer downloads from `releases/latest/download/`.

A released client appends `@<digest>` to the image reference it pulls and runs
(`darthjee/kerghan-standalone:<tag>[-offline]@sha256:<digest>`); a repository (unstamped) client
falls back to the tag. See [../standalone.md](../../standalone.md).

**Re-runs.** Re-running only `release-kerghan-assets` reuses the workspace of the same workflow,
so it re-stamps the same digests. Re-running `release-kerghan-standalone` pushes again and writes
new digests (a rebuild yields new index digests), so `release-kerghan-assets` must be re-run after
it, or the published client pins the previous digests. "Rerun workflow from failed" does this
through the `requires` chain; when rerunning the standalone job by hand, rerun the assets job too.

The installer one-liner downloads `install.sh` from `releases/latest/download/`, which then
downloads `kerghan` from the same release. How users verify the assets with `SHA256SUMS`, and
what the images contain, is in [../standalone.md](../../standalone.md).

## Production Dockerfile base selection

`darthjee/production_kerghan-base` uses a different tag per architecture (`:<ver>` for amd64,
`:<ver>-arm64` for arm64), so `dockerfiles/release_kerghan/Dockerfile` declares one stage per
architecture (`base-amd64`, `base-arm64`) and selects `FROM base-${TARGETARCH:-amd64} as base`.
BuildKit fills `TARGETARCH` from the target platform and only pulls the stage it needs. The global
`ARG TARGETARCH` deliberately has **no default**: a default would override BuildKit's automatic
value (an arm64 build would silently pick `base-amd64`). The legacy builder leaves it empty, so the
`:-amd64` fallback keeps it on the amd64 base. `BASE_VERSION` defaults to `latest`; only
`release-kerghan` pins it. Note that a local `docker-compose build base_prod_build` on an arm64
host now builds from `production_kerghan-base:latest-arm64`.

## Shared base Dockerfile

All four `*-base` images are built by `bin/image.sh` from the single
`dockerfiles/base/Dockerfile`, selecting the image with `docker build --target <image>`. The
per-image differences (base image, user, home/app/source directories, yarn cache path, rsync pin,
and the user running `yarn_builder.sh`) are build args set per image in the `build_args` function
of `bin/image.sh`; the only per-image content left in the Dockerfile is each target's exec-form
`CMD`. Consequences:

- Since the arg sets live in `bin/image.sh`, `skip_if_unchanged` diffs both `dockerfiles/base/` and
  `bin/image.sh`, and compares the base image pins: a change to any of them rebuilds all four
  images on the next tag (`FORCE_IMAGE_BUILD` still bypasses the guard), so it comes with a
  [base image version](#base-image-versions) bump.
- The parent images are pinned by digest in the root [`images`](ci-setup.md#image-pins) file:
  `bin/image.sh` passes `SCRIPTS_IMAGE` (the `scripts` key) and `NODE_IMAGE` (the `node` key, or
  `circleci-node` for `circleci_kerghan-base`) as build args. The `ARG` defaults at the top of
  `dockerfiles/base/Dockerfile` are copies synced by `scripts/bump_image.sh`. The
  `FROM darthjee/scripts` lines of the leaf Dockerfiles are copies of the same `scripts` pin.
- The rsync pin (`RSYNC_VERSION`) is an apt version pattern, set per image in `build_args`, not an
  exact version. `kerghan-base` and `vite_kerghan-base` (Debian bookworm) use
  `3.2.7-1+deb12u*`: it fixes upstream 3.2.7 and the deb12 revision, and accepts any point build.
  `circleci_kerghan-base` (Ubuntu noble) uses `3.2.*`: it fixes upstream 3.2 and accepts any patch
  and distro build, because Ubuntu moved noble from 3.2.7 to 3.2.8. There are no exact pins because
  the Ubuntu and Debian archives only serve the newest build, so an exact pin breaks the release
  once a security update lands. The Debian pattern stays distro-specific, so a parent OS change
  fails loudly; the noble pattern is not distro-specific, which is accepted because the parent
  images are digest-pinned in `images`. `dockerfiles/base/Dockerfile` quotes the argument
  (`"rsync=$RSYNC_VERSION"`), so the shell does not expand the `*`. `production_kerghan-base`
  passes an empty value and installs no rsync.
- `BUILDER_USER` is `root` for `kerghan-base`, `vite_kerghan-base` and `circleci_kerghan-base`: `yarn_builder.sh` has to be
  able to write to the root-owned global yarn cache in the node images, otherwise it finds no new
  packages and the pre-warmed cache ends up empty. `production_kerghan-base`
  keeps running it as its own user. (`circleci_node` 0.3.0 gives its non-root user a yarn cache at
  `~/.cache/yarn/v6`, so only root hits the global path the script copies from.)

### Base image versions

The `*-base` entries of the root `version` file name the tags `release-image` publishes. The
consumers that pull a published base image name it literally: the `circleci_kerghan-base` and
`vite_kerghan-base` executors in `.circleci/config.yml` and the `frontend` stage of
`dockerfiles/kerghan_standalone/Dockerfile`. A base image only exists after a tag build published
it, so a version bump lands in two changes:

1. **Bump `version`.** The change that alters the base images (`dockerfiles/base/`,
   `bin/image.sh` or the `scripts`, `node` or `circleci-node` pin) raises the four `*-base` entries
   together. Consumers stay on the previous, published version: a branch push publishes nothing, so
   pointing them at the new version would break CI. Never publish changed content under an existing
   version, which would re-push our own tag.
2. **Next tag.** Its `release-image` jobs publish the new version and leave the previous tags
   untouched. `release-kerghan` already builds on the new `production_kerghan-base`, because it
   reads `version` and requires the jobs of the same pipeline that publish it.
3. **Adopt it.** A follow-up change moves the consumers (and the docs naming the pulled tag) to
   the new version.

If the `release-image` jobs of that first tag fail, rerun them: `skip_if_unchanged` compares with
the previous tag, so a later tag with no new base change skips the publish
(`FORCE_IMAGE_BUILD` bypasses the guard).

