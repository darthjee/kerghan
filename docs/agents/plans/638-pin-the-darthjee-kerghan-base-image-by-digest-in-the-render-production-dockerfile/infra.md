# Infra Plan: Pin the darthjee/kerghan base image by digest in the Render production Dockerfile

Main plan: [plan.md](plan.md)

## Overview
Deploy Render from `docker.io/darthjee/kerghan@sha256:<index digest>`, using the digest `release-kerghan` records, instead of having Render build a thin Dockerfile from the release tag.

## Context
A re-pushed release tag of `darthjee/kerghan` currently changes what production runs on the next Render build. `release-kerghan` already writes `release/kerghan-digest` (`kerghan=sha256:<64 hex>`) and persists it to the CircleCI workspace (#635). `build-and-release` already requires that job.

## Steps

- [01 — Deploy by digest](infra/01-deploy-by-digest.md)
- [02 — Wire CI and drop the thin Dockerfile](infra/02-ci-and-thin-dockerfile.md)
- [03 — Update the docs](infra/03-docs.md)

## CI Checks
- `scripts/`: `docker-compose run --rm scripts_tests` (CI job: `scripts_tests`)

## Notes
- Manual step, done by the maintainer and not by this change: after the merge and before the next release tag, switch the Render `kerghan` service source to the existing image `docker.io/darthjee/kerghan:<currently released version>` (Settings > Build > Source > Edit), then check the service id, URL, environment variables and health. State this in the PR description.
- `deploy.sh` does not update the image path configured on the service; the maintainer handles that.
- Pipelines of tags released before this change cannot deploy once the service is switched.
- The first real release is checked by hand: the live deploy's image reference matches the digest in the `release-kerghan` log.
