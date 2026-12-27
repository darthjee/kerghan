# Runs the whole standalone bats suite (standalone/test), and the release script suites of
# scripts/test/ (service scripts_tests_bash32), on bash 3.2.57, the bash macOS ships; see
# docs/agents/standalone/client-completion.md#bash-32.
#
# The official bash:3.2 image keeps bash 3.2.57 at /usr/local/bin/bash, the only bash on PATH.
# Never `apk add bash` (or bats, which depends on it): that would put a second, newer bash on
# PATH. git (which also fetches bats-core) and jq are kept, for the release script suites; neither
# depends on Alpine's bash. bats-core is installed from the upstream v1.11.0 tag (the
# bats/bats:1.11.0 pin). The CircleCI job standalone_tests_bash32 mirrors these steps.
FROM bash:3.2@sha256:2556c2da19c32c1614d318645c73a7bf64d38be21cf69e98e3ca51f053983719

ARG BATS_VERSION=v1.11.0

RUN apk add --no-cache git jq \
 && git clone --depth 1 --branch "$BATS_VERSION" https://github.com/bats-core/bats-core.git /tmp/bats-core \
 && /tmp/bats-core/install.sh /usr/local \
 && rm -rf /tmp/bats-core
