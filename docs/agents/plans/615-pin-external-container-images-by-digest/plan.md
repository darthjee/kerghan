# Plan: Pin external container images by digest

Issue: [615-pin-external-container-images-by-digest.md](../../issues/615-pin-external-container-images-by-digest.md)

## Overview

Every external container image Kerghan runs, builds on or ships gets pinned as `<repo>:<tag>@sha256:<index digest>`. A new root pins file, `images`, is the single source of truth, and it also takes over the Tent version from `version`.

`infra` owns the pins file and a generic `scripts/bump_image.sh`:

- bump to a tag, or refresh the current tag;
- an offline `--check`, run by `scripts_tests`;
- an online `--drift`, run by a weekly anonymous scheduled workflow;
- a multi-arch guard for the images that ship in standalone.

`infra` also pins every infra-owned reference and reworks `bin/release_kerghan_standalone.sh`.

`standalone` makes the standalone image write `/vault/.env` from the pins file, with full digest references online and tag-only references offline. It moves MySQL into `.env` variables, pins its own literals, and extends the smoke test.

## Agents involved

- [infra](infra.md)
- [standalone](standalone.md)

## Shared contracts

### The pins file: `images` (repository root)

- One line per image, `key=value`, read with `grep '^<key>=' images | sed -e 's/^<key>=//'`, the same way `version` is read today.
- Value format: `<repo>:<tag>@sha256:<64 lowercase hex>`, the multi-arch index digest, or the manifest digest when the tag has no index.
- Keys, all created by `infra`:

| Key | Image (current tag) | Ships in standalone (multi-arch guard) |
|---|---|---|
| `tent` | `darthjee/tent:1.4.0` | yes |
| `tent-test` | `darthjee/tent-test:1.4.0` | no |
| `mysql` | `mysql:8.4.11` | yes |
| `mysql-legacy` | `mysql:9.3.0` | yes |
| `docker-cli` | `docker:27.5.1-cli` | yes |
| `vault` | `darthjee/vault:0.4.0` | yes |
| `scripts` | `darthjee/scripts:0.15.0` | no |
| `node` | `darthjee/node:0.3.0` | no |
| `circleci-node` | `darthjee/circleci_node:0.3.0` (base Dockerfile) | no |
| `circleci-node-executor` | `darthjee/circleci_node:0.2.1` (`.circleci/config.yml` executor) | no |
| `bats` | `bats/bats:1.11.0` | no |
| `bash` | `bash:3.2` | no |
| `whoami` | `traefik/whoami:v1.10.3` | no |
| `navi-hey` | `darthjee/navi-hey:1.6.1` | no |
| `circleci-cli` | `circleci/circleci-cli:1.0.50849-alpine` | no |
| `binfmt` | `tonistiigi/binfmt:<explicit tag chosen at bump>` | no |
| `alpine` | `alpine:<exact 3.x tag chosen at bump>` | no |

- The `tent=` line is **removed** from `version`. Every reader of Tent's version reads the `tent` key of `images` instead.

### `/vault/.env` (written by `dockerfiles/kerghan_standalone/Dockerfile`, read by `standalone/vault/docker-compose.yml`)

- Variables: `TENT_IMAGE`, `KERGHAN_VERSION`, `LOGS_IMAGE`, `MYSQL_IMAGE`, `MYSQL_LEGACY_IMAGE`. No others; the smoke test enforces the allowlist.
- **Online** (`standalone` target): `TENT_IMAGE`=`tent`, `LOGS_IMAGE`=`docker-cli`, `MYSQL_IMAGE`=`mysql` and `MYSQL_LEGACY_IMAGE`=`mysql-legacy`, each the full pins-file value.
- **Offline** (`standalone-offline` target): the same values with the `@sha256:<digest>` suffix stripped (`repo:tag`).

### Offline tarballs (produced by infra's release script, consumed by the standalone offline image)

`bin/release_kerghan_standalone.sh` saves each standalone image under `standalone/images/<arch>/<name>.tar`. Names stay the same: `kerghan`, `mysql`, `mysql-legacy`, `tent`, `docker-cli`. Each image is pulled by its per-platform digest **resolved from the pinned index reference**, and re-tagged as the plain `repo:tag`, exactly matching the offline `/vault/.env` values.

### Synced literal copies inside standalone-owned files

`bump_image.sh` (infra) rewrites and checks these copies, so standalone must write them in exactly this shape:

- `dockerfiles/kerghan_standalone/Dockerfile`: `FROM <vault value> AS standalone`, the full pins value.
- `standalone/scripts/verify_client_ip/docker-compose.yml`: `image: <whoami value>`.
- `standalone/scripts/smoke_test.sh`: the `alpine` value, used literally as `docker run --rm <alpine value> ...`.
- Prose under `docs/agents/standalone/`: tag only (`repo:tag`, no digest).

### Ordering

`infra` step 01 (pins file + `bump_image.sh`, with real digests resolved over the network) lands first. Standalone's work reads the `images` file and relies on `--check`. The Dockerfile change (standalone 01) and the release-script change (infra 04) must ship in the same PR, because both stop reading `tent=` from `version`.
