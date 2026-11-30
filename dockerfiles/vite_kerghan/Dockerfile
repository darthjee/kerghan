ARG BASE_VERSION=latest
FROM darthjee/scripts:0.15.0@sha256:42429bbe742fd82e8e9a076d2de4e625188dada5145a1c4e62e7ffdab555ba38 as scripts
FROM darthjee/vite_kerghan-base:${BASE_VERSION} as base

COPY --chown=node:node \
  ./frontend/package.json frontend/yarn.lock \
  /home/node/app/

######################################

FROM base as builder

ENV HOME_DIR /home/node

USER root
COPY --chown=node:node --from=scripts /home/scripts/builder/yarn_builder.sh /usr/local/sbin/yarn_builder.sh
RUN /bin/bash yarn_builder.sh
USER node

#######################
# FINAL IMAGE
FROM base
ENV HOME_DIR /home/node

COPY --chown=node:node --from=builder /home/node/yarn/new/ /usr/local/share/.cache/yarn/v6/

USER node
