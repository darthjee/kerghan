# Infra Plan: Fix Failure on release

Main plan: [plan.md](plan.md)

## Overview

The `release-circleci_kerghan-base` jobs (amd64 and arm64) fail because `bin/image.sh` pins `RSYNC_VERSION=3.2.7-1ubuntu1.5`, and Ubuntu's archive no longer serves that build. Switch every rsync pin to an upstream-plus-revision-prefix wildcard, quote the argument in the shared base Dockerfile, bump the `*-base` versions to `0.1.4`, and document the policy.

## Context

- `bin/image.sh`, `build_args`: `kerghan-base` and `vite_kerghan-base` pass `RSYNC_VERSION=3.2.7-1+deb12u6` (Debian bookworm, from `darthjee/node`). `circleci_kerghan-base` passes `RSYNC_VERSION=3.2.7-1ubuntu1.5` (Ubuntu noble, from `darthjee/circleci_node`). `production_kerghan-base` passes an empty value (no rsync).
- `dockerfiles/base/Dockerfile` line 27 installs `rsync=$RSYNC_VERSION` unquoted.
- `kerghan-base`, `vite_kerghan-base` and `production_kerghan-base` already published `0.1.3` on Docker Hub (amd64 and arm64). `circleci_kerghan-base:0.1.3` does not exist. `releases.md` ("Base image versions") forbids publishing changed content under an existing version, and changing `bin/image.sh` makes `skip_if_unchanged` rebuild all four images. So all four go to `0.1.4`.
- Consumers (`.circleci/config.yml`, `dockerfiles/kerghan_standalone/Dockerfile`, `docs/agents/architecture/infra/ci-jobs.md`, `docs/agents/standalone/inner-stack.md`, `.claude/agents/infra.md`) stay on `0.1.2`. Adopting `0.1.4` is a follow-up after the next tag publishes it.

## Steps

- [01 — Verify apt accepts the wildcard pins](infra/01-verify-apt-wildcard.md)
- [02 — Switch the rsync pins to wildcards](infra/02-wildcard-rsync-pins.md)
- [03 — Bump base versions and document the policy](infra/03-bump-version-and-docs.md)

## CI Checks

- `scripts/test` (bats, includes `image.bats`): `docker-compose run --rm scripts_tests` (CI job running `bats scripts/test`)
- The real check is the next tag's `release-image` jobs for the four `*-base` images (amd64 and arm64). They only run on a tag, or with `FORCE_IMAGE_BUILD`.

## Notes

- Never run apt, docker build steps or bats on the host outside docker/docker-compose (CLAUDE.md boundary).
- If step 01 shows apt rejects the glob on any distro or arch, **stop and report back**. Do not fall back to an exact pin or an unpinned install; the issue says this goes back to discussion.
- Keep the patterns distro-specific (`ubuntu1.*`, `deb12u*`). Do not unify them into one `3.2.7-1*` pattern: a parent image that changes OS should fail loudly.
- Do not move any consumer to `0.1.4` in this change.
