# darthjee/kerghan-standalone: the whole Kerghan stack in one Vault
# (Docker-in-Docker) container. Build context: the repo root.
#
#   docker build -f dockerfiles/kerghan_standalone/Dockerfile \
#     --target standalone --build-arg KERGHAN_VERSION=<v> \
#     -t darthjee/kerghan-standalone:<v> .
#
# --build-arg KERGHAN_DIGEST=sha256:<64 hex> additionally pins the inner
# darthjee/kerghan:<v> image to that multi-arch index digest. The release
# always passes it; without it the build is unpinned.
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
# Index digest of darthjee/kerghan:<KERGHAN_VERSION> (sha256:<64 hex>). Empty
# means the inner image is not pinned.
ARG KERGHAN_DIGEST=

COPY standalone/vault/ /vault/
# Tent rules: single source in proxy/prod_configuration/rules/, issue #630.
COPY proxy/prod_configuration/rules/ /vault/tent/configuration/rules/
COPY --from=frontend /home/node/app/dist/ /vault/tent/static/
# Kerghan's custom Tent middlewares (runtime code only, no tests), used by
# the standalone Tent rules. Mounted into the stock Tent image.
COPY proxy/extension/loader.php /vault/tent/extension/loader.php
COPY proxy/extension/lib/ /vault/tent/extension/lib/

# /vault/.env is read by `docker compose` automatically. It holds no secrets.
# Every external image of the inner stack comes from the root `images` pins file,
# as the full <repo>:<tag>@sha256:<index digest> reference. The file is read
# through a bind mount, so it never lands in a layer. darthjee/kerghan is not in
# that file: it is built by the same release, which provides its digest through
# KERGHAN_DIGEST (KERGHAN_IMAGE=darthjee/kerghan:<v>@<digest>).
RUN --mount=type=bind,source=images,target=/tmp/images \
    set -e; \
    if [ -n "$KERGHAN_DIGEST" ]; then \
      { [ "${#KERGHAN_DIGEST}" -eq 71 ] \
        && printf '%s\n' "$KERGHAN_DIGEST" | grep -Eq '^sha256:[0-9a-f]{64}$'; } \
        || { echo "KERGHAN_DIGEST must match sha256:<64 lowercase hex>, got: $KERGHAN_DIGEST" >&2; exit 1; }; \
    fi; \
    kerghan_ref="darthjee/kerghan:$KERGHAN_VERSION${KERGHAN_DIGEST:+@$KERGHAN_DIGEST}"; \
    pin() { \
      value=$(grep "^$1=" /tmp/images | sed -e "s/^$1=//"); \
      [ -n "$value" ] || { echo "images file has no $1= entry (or it is empty)" >&2; return 1; }; \
      echo "$value"; \
    }; \
    tent_ref=$(pin tent); \
    logs_ref=$(pin docker-cli); \
    database_ref=$(pin mysql); \
    legacy_database_ref=$(pin mysql-legacy); \
    phpmyadmin_ref=$(pin phpmyadmin); \
    printf 'TENT_IMAGE=%s\nKERGHAN_IMAGE=%s\nLOGS_IMAGE=%s\nMYSQL_IMAGE=%s\nMYSQL_LEGACY_IMAGE=%s\nPHPMYADMIN_IMAGE=%s\n' \
      "$tent_ref" "$kerghan_ref" "$logs_ref" "$database_ref" "$legacy_database_ref" "$phpmyadmin_ref" > /vault/.env; \
    cat /vault/.env

#######################
# Offline image: inner images preloaded from /vault/images/*.tar.
# standalone/images/<arch>/ (amd64, arm64) must exist and hold that
# architecture's `docker save` tarballs before building this target:
# kerghan.tar (darthjee/kerghan:<v>, saved from the KERGHAN_DIGEST pinned
# reference) and, named after their `images` keys, mysql.tar, mysql-legacy.tar
# (only for the #469 migration release), tent.tar and docker-cli.tar (the logs
# collector). There is no phpmyadmin.tar: the offline variant does not bundle
# phpMyAdmin (PHPMYADMIN_IMAGE is only a plain tag there, never used). They are produced by bin/release_kerghan_standalone.sh; only the
# folder matching TARGETARCH is copied, so a multi-platform build gives each
# architecture its own.
#
# /vault/.env references plain <repo>:<tag> here, matching the tags of the
# tarballs: the pinned index digest cannot resolve against a loaded image. The
# bytes are pinned all the same, because the release saves them from the pinned
# digests.
FROM standalone AS standalone-offline

# ARGs do not carry over from the parent stage. No default: a default would
# override BuildKit's automatic TARGETARCH; the legacy builder leaves it
# empty, which selects amd64 below.
ARG TARGETARCH

COPY standalone/images/${TARGETARCH:-amd64}/ /vault/images/
# Strips the digests from the inherited /vault/.env, so both variants come from
# the same lines.
RUN set -e; \
    sed -i -E 's/@sha256:[0-9a-f]{64}$//' /vault/.env; \
    if grep -q '@sha256:' /vault/.env; then \
      echo "/vault/.env still holds a digest reference" >&2; exit 1; \
    fi; \
    cat /vault/.env
ENV COMPOSE_UP_ARGS="--pull never"
