# Shared, parameterised Dockerfile for all the *-base images:
#   kerghan-base, vite_kerghan-base, production_kerghan-base, circleci_kerghan-base
#
# Each image is selected with `docker build --target <image>` and the per-image
# build args are supplied by bin/image.sh (see the `build_args` function there).
#
# The darthjee/scripts and darthjee/node (or darthjee/circleci_node) images are
# pinned by digest in the root `images` file (keys scripts, node and
# circleci-node).

# Only visible to the FROM lines below. bin/image.sh always passes both from
# `images`; the defaults, synced by scripts/bump_image.sh, only keep a plain
# `docker build` valid.
ARG SCRIPTS_IMAGE=darthjee/scripts:0.15.0@sha256:42429bbe742fd82e8e9a076d2de4e625188dada5145a1c4e62e7ffdab555ba38
ARG NODE_IMAGE=darthjee/node:0.3.0@sha256:edf1608883deb67ea8d5f45af0fed69d9f9139253687a378366937c7a8c3cdaa

FROM ${SCRIPTS_IMAGE} AS scripts
FROM ${NODE_IMAGE} AS base

ARG USER_NAME
# apt version pattern for rsync, set per image in bin/image.sh (build_args) with a
# wildcard on the distro build (quoted below so the shell passes the * to apt).
# Empty means rsync is not installed.
ARG RSYNC_VERSION

USER root
RUN if [ -n "$RSYNC_VERSION" ]; then \
      apt-get update \
      && apt-get install -y --no-install-recommends "rsync=$RSYNC_VERSION" \
      && rm -rf /var/lib/apt/lists/*; \
    fi
USER $USER_NAME

######################################

FROM base AS builder

ARG USER_NAME
ARG HOME_DIR
ARG APP_DIR
ARG SOURCE_DIR
# User running yarn_builder.sh. It must be able to write to the global yarn cache
# (/usr/local/share/.cache/yarn/v6, owned by root in the node images), otherwise
# yarn_builder.sh finds no "new" packages and the pre-warmed cache ends up empty.
# bin/image.sh sets it to root for the images that are meant to be warmed
# (kerghan-base, vite_kerghan-base, circleci_kerghan-base) and to $USER_NAME for the others.
ARG BUILDER_USER

ENV HOME_DIR=$HOME_DIR

COPY --chown=$USER_NAME:$USER_NAME \
  ./$SOURCE_DIR/package.json $SOURCE_DIR/yarn.lock \
  $APP_DIR/

USER $BUILDER_USER
COPY --chown=$USER_NAME:$USER_NAME --from=scripts /home/scripts/builder/yarn_builder.sh /usr/local/sbin/yarn_builder.sh
# TODO: confirm whether yarn_builder.sh takes a production-only-deps flag
# (mirrors majora's `poetry_builder.sh --only main`) once darthjee/scripts is inspectable.
RUN /bin/bash yarn_builder.sh

#######################
# FINAL IMAGE (common part)
FROM base AS final

ARG USER_NAME
ARG HOME_DIR
ARG YARN_CACHE_DIR

ENV HOME_DIR=$HOME_DIR

COPY --chown=$USER_NAME:$USER_NAME --from=builder $HOME_DIR/yarn/new/ $YARN_CACHE_DIR/

USER $USER_NAME

#######################
# PER-IMAGE TARGETS
# An exec-form CMD cannot be parameterised by an ARG without going through
# `sh -c`, so each image keeps its own CMD in a thin target.

FROM final AS kerghan-base

# The dev container mounts ./backend over /home/node/app at runtime (see
# docker-compose.yml), so there's no compiled TS source at image-build time —
# the build has to run against the mounted source right before starting the
# compiled Nest entrypoint.
CMD ["sh", "-c", "yarn build && node dist/main.js"]

FROM final AS vite_kerghan-base

CMD ["npm", "run", "server"]

FROM final AS production_kerghan-base

CMD ["node", "dist/main.js"]

FROM final AS circleci_kerghan-base
