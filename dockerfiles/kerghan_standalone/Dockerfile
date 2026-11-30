# darthjee/kerghan-standalone: the whole Kerghan stack in one Vault
# (Docker-in-Docker) container. Build context: the repo root.
#
#   docker build -f dockerfiles/kerghan_standalone/Dockerfile \
#     --target standalone --build-arg KERGHAN_VERSION=<v> \
#     -t darthjee/kerghan-standalone:<v> .
#
# BuildKit is required (TARGETARCH / BUILDPLATFORM, RUN --mount and the
# per-Dockerfile Dockerfile.dockerignore). No secret is baked into any stage.
#
# Specs: see the "Standalone distribution" entry in docs/agents/specs.md.

#######################
# Frontend build (architecture-independent output, so it runs on the build
# platform). Note: darthjee/vite_kerghan-base:0.1.2 is published for amd64
# only (arm64 lives under the -arm64 tag), so an arm64 build host runs this
# stage under emulation.
FROM --platform=$BUILDPLATFORM darthjee/vite_kerghan-base:0.1.2 AS frontend

USER node
WORKDIR /home/node/app

COPY --chown=node:node frontend/package.json frontend/yarn.lock /home/node/app/
RUN yarn install --frozen-lockfile --non-interactive

COPY --chown=node:node frontend/ /home/node/app/
RUN yarn build

#######################
# Online image: inner images are pulled by Vault on first start.
FROM darthjee/vault:0.4.0@sha256:72621abb568715064f26cc6a11f2cb7e55a4121cf14ff0d298b6772643aceb41 AS standalone

ARG KERGHAN_VERSION=latest

COPY standalone/vault/ /vault/
COPY --from=frontend /home/node/app/dist/ /vault/tent/static/
# Kerghan's custom Tent middlewares (runtime code only, no tests), used by
# the standalone Tent rules. Mounted into the stock Tent image.
COPY proxy/extension/loader.php /vault/tent/extension/loader.php
COPY proxy/extension/lib/ /vault/tent/extension/lib/

# /vault/.env is read by `docker compose` automatically. It holds no secrets.
# Tent's version is the `tent=` line of the root `version` file (a single
# multi-arch tag), read through a bind mount so the file never lands in a layer.
RUN --mount=type=bind,source=version,target=/tmp/version \
    set -e; \
    tent_version=$(grep '^tent=' /tmp/version | sed -e 's/^tent=//'); \
    [ -n "$tent_version" ] || { echo "version file has no tent= entry" >&2; exit 1; }; \
    printf 'TENT_IMAGE=%s\nKERGHAN_VERSION=%s\nLOGS_IMAGE=%s\n' "darthjee/tent:$tent_version" "$KERGHAN_VERSION" "docker:27.5.1-cli" > /vault/.env; \
    cat /vault/.env

#######################
# Offline image: inner images preloaded from /vault/images/*.tar.
# standalone/images/<arch>/ (amd64, arm64) must exist and hold that
# architecture's `docker save` tarballs of darthjee/kerghan:<v>, mysql:8.4.11
# (mysql.tar), mysql:9.3.0 (mysql-legacy.tar, only for the #469 migration
# release), docker:27.5.1-cli (docker-cli.tar, the logs collector) and the
# single multi-arch Tent tag (tent.tar) before building this target. They are
# produced by bin/release_kerghan_standalone.sh; only the folder matching
# TARGETARCH is copied, so a multi-platform build gives each architecture its
# own.
FROM standalone AS standalone-offline

# ARGs do not carry over from the parent stage. No default: a default would
# override BuildKit's automatic TARGETARCH; the legacy builder leaves it
# empty, which selects amd64 below.
ARG TARGETARCH

COPY standalone/images/${TARGETARCH:-amd64}/ /vault/images/
ENV COMPOSE_UP_ARGS="--pull never"
