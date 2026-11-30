# Pin every infra-owned reference

Replace each in-scope tag-only reference in infra-owned files with its full `images` value (or have `bump_image.sh` write them). Then make `--check` pass.

- **`docker-compose.yml`:** `mysql` (twice), `darthjee/tent`, `darthjee/tent-test` (twice), `bats/bats`, `darthjee/navi-hey`, `circleci/circleci-cli`. Leave `phpmyadmin/phpmyadmin`, `darthjee/kerghan` and the local-only tags alone.
- **`.circleci/config.yml`:** `mysql` (service), `darthjee/tent` (three times), `darthjee/tent-test`, `bats/bats` (twice), `bash:3.2`, `darthjee/circleci_node:0.2.1` (key `circleci-node-executor`). Leave the `circleci_kerghan-base`/`vite_kerghan-base` executors (this repository builds them) and `ubuntu-2204:current`/`cimg/base:stable` alone. If CircleCI rejects `repo:tag@sha256:`, see the note in [infra.md](../infra.md#notes).
- **`dockerfiles/kerghan`, `vite_kerghan`, `release_kerghan`:** `FROM darthjee/scripts:0.15.0` becomes the `scripts` value.
- **`dockerfiles/scripts_tests/Dockerfile`:** `FROM` the `bats` value. **`dockerfiles/bats_bash32/Dockerfile`:** `FROM` the `bash` value.
- **`dockerfiles/base/Dockerfile` and `bin/image.sh`:**
  - Replace `ARG SCRIPTS_IMAGE=...`, `ARG NODE_IMAGE_VERSION` and `ARG BASE_IMAGE` with a full-reference argument per stage (e.g. `ARG SCRIPTS_IMAGE`, `ARG NODE_IMAGE`; `FROM ${NODE_IMAGE} AS base`).
  - `bin/image.sh`'s `build_args` reads `scripts`, `node` and `circleci-node` from `images` (`circleci_kerghan-base` uses `circleci-node`, the others `node`) and passes them as `--build-arg`.
  - Keep a valid placeholder default only if the legacy builder needs one, and keep it pinned.
  - Bump the base image versions per [infra.md](../infra.md#notes).
- **`bin/image.sh`, `bin/release_kerghan.sh`, `bin/release_kerghan_standalone.sh`:** `docker run --privileged --rm tonistiigi/binfmt` becomes the `binfmt` value, read from `images` at runtime (preferred, so there is no literal), or a pinned literal.
- **Prose copies** (`docs/agents/architecture/infra/*.md`, `docs/agents/folder-structure.md`, `.claude/agents/infra.md`, `.claude/agents/proxy.md`, `README.md`): tag only. Update the text that calls `version` the source of truth for Tent to point at `images`.

## Files to Change

- `docker-compose.yml`, `.circleci/config.yml` — pinned references.
- `dockerfiles/kerghan/Dockerfile`, `dockerfiles/vite_kerghan/Dockerfile`, `dockerfiles/release_kerghan/Dockerfile`, `dockerfiles/scripts_tests/Dockerfile`, `dockerfiles/bats_bash32/Dockerfile` — pinned `FROM`.
- `dockerfiles/base/Dockerfile`, `bin/image.sh` — full-reference build arguments read from `images`.
- `version` — base image version bump (and its consumers in `.circleci/config.yml` and the `dockerfiles/*` `BASE_VERSION` defaults).
- `bin/release_kerghan.sh`, `bin/image.sh` — pinned `binfmt`.
- `.claude/agents/infra.md`, `.claude/agents/proxy.md`, `docs/agents/folder-structure.md`, `README.md` — prose.
