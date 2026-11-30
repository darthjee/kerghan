# Infra Plan: Pin external container images by digest

Main plan: [plan.md](plan.md)

## Shared contracts

- **Produces** the root `images` pins file (format, keys and the multi-arch-guarded set exactly as in [plan.md](plan.md#shared-contracts)), with real digests resolved over the network, and removes `tent=` from `version`.
- **Produces** `scripts/bump_image.sh`, whose `--check` rewrites and verifies the literal copies inside standalone-owned files: the `vault` `FROM` line, the `whoami` and `alpine` values, and the tag-only prose under `docs/agents/standalone/`.
- **Produces** offline tarballs re-tagged as plain `repo:tag` (no digest), pulled by the per-platform digest resolved from the pinned index, which is what the offline `/vault/.env` references.
- **Relies on** standalone's Dockerfile reading the `tent`, `docker-cli`, `mysql` and `mysql-legacy` keys from `images` instead of `tent=` from `version`. Both changes ship in the same PR.

## Steps

- [01 — Pins file and generic bump tool](infra/01-pins-file-and-bump-image.md)
- [02 — Move Tent out of `version`; wrapper scripts](infra/02-tent-out-of-version-and-wrappers.md)
- [03 — Pin every infra-owned reference](infra/03-pin-infra-references.md)
- [04 — Release script reads pinned references](infra/04-release-script.md)
- [05 — CI check, weekly drift workflow and docs](infra/05-ci-drift-and-docs.md)

## CI Checks

- `scripts/`, `bin/`: `docker-compose run --rm scripts_tests` (the image from `dockerfiles/scripts_tests`), or `bats scripts/test` inside it (CI job: `scripts_tests`).
- Pins: `scripts/bump_image.sh --check` (CI job: `scripts_tests`, replacing the "Tent pins in sync" step).
- CircleCI config: `docker-compose run --rm circleci_validate` or the `circleci/circleci-cli` service, `circleci config validate`.
- Proxy lint and tests still pass on the pinned Tent images: `.claude/scripts/check_proxy.sh`.

## Notes

- **Resolving digests needs the network and Docker** (`docker buildx imagetools inspect`). Run `bump_image.sh <key> <tag>` once per key to populate `images`; never hand-type digests.
- **Base images.** Pinning `darthjee/node`, `darthjee/circleci_node` and `darthjee/scripts` changes `dockerfiles/base/` and `bin/image.sh`, so `skip_if_unchanged` rebuilds the base images on the next tag. Republishing the same base version would re-push our own tag, the very thing this issue forbids. Bump the base image versions in `version` and every consumer, following the existing base-image bump process documented in `docs/agents/architecture/infra/releases.md`. The standalone Dockerfile's `FROM darthjee/vite_kerghan-base:<v>` is standalone-owned: hand it the new version (or leave it to `--check` if a bump script owns it), and coordinate in the same PR.
- **CircleCI syntax for `repo:tag@sha256:`.** Verify that the docker executor and `services` images accept it. If not, use `repo@sha256:<digest>` in `.circleci/config.yml` with the tag in a trailing comment, and teach `--check` that shape for that file only.
- **Out of scope** (leave as is): `darthjee/*-base`, `darthjee/kerghan`, `darthjee/dev_kerghan`, `phpmyadmin/phpmyadmin`, `ubuntu-2204:current`, `cimg/base:stable`.
- `docs/agents/architecture/security.md`'s Tent recheck pin keeps moving only by hand (#612), so `bump_image.sh` must not rewrite it.
