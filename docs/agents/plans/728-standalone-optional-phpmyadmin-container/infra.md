# Infra Plan: Standalone: optional phpMyAdmin container

Main plan: [plan.md](plan.md)

## Shared contracts

- Produce the `phpmyadmin` key in `images`: `phpmyadmin=phpmyadmin:5.2.3@sha256:d83e1d3f616cee67a335bcf51010e3c2f62ada3d0afc9a9f6b765873c75e126a`. The standalone Dockerfile reads it.
- The release requires the pin but never bundles the image in the offline variant.

## Implementation Steps

### Step 1 — Pin the image

- Add the `phpmyadmin` line to `images`. `scripts/bump_image.sh` only updates existing keys, so add the line by hand, then confirm the digest with `scripts/bump_image.sh --drift` (the tag must not be reported as moved).
- Add `phpmyadmin` to `MULTI_ARCH_KEYS` in `scripts/bump_image.sh`: the online image runs on amd64 and arm64.
- Keep the `phpmyadmin/phpmyadmin` entry of `ALLOWED_IMAGES`: the development stack still uses it unpinned. Make its comment say it is the development stack's image, not the standalone one.
- Extend `scripts/test/bump_image.bats`: the fixture `images` file and the multi-arch guard loop.

### Step 2 — Require the pin in the release, and update the docs

- Add `phpmyadmin` to `REQUIRED_KEYS` in `bin/release_kerghan_standalone.sh`, so a missing or undigested pin stops the release before any Docker call. Do not add a `save_shipped_image` call; add a comment saying why (online variant only).
- Extend the release fixture and the missing and empty pin loops in the bats suite, and assert that no `phpmyadmin` tarball is saved.
- Update the image pin docs and the security page.

## Files to Change

- `images` — the `phpmyadmin` pin
- `scripts/bump_image.sh` — `MULTI_ARCH_KEYS` and the `ALLOWED_IMAGES` comment
- `scripts/test/bump_image.bats` — fixture and guard loop
- `bin/release_kerghan_standalone.sh` — `REQUIRED_KEYS` and the comment
- `scripts/test/helpers/release_standalone.bash`, `scripts/test/release_kerghan_standalone.bats` — fixture pin and tests
- `docs/agents/architecture/infra/ci-setup.md`, `docs/agents/architecture/infra/ci-jobs.md`, `docs/agents/architecture/infra/releases.md` — wherever they list the pinned or bundled images
- `docs/agents/architecture/security.md` — the standalone phpMyAdmin: pinned, off by default, loopback by default, `root` blocked, and the accepted risk of opening it with only a warning. Keep the statement that `phpmyadmin/phpmyadmin` (development) is unpinned

## CI Checks

- `scripts/`, `bin/`: `docker run --rm` of the `bats` pin as in the CI job that runs `bats scripts/test` (see `.circleci/config.yml`)
- `images`: `scripts/bump_image.sh --check`

## Notes

- Checked while planning, in a scratch copy: with the pin, the multi-arch key and a compose service using `${PHPMYADMIN_IMAGE}`, `--check` passes, and the pin does not clash with `phpmyadmin/phpmyadmin`.
- `docs/agents/architecture/security.md` is excluded from the prose sync, so a version written there would not be updated by `bump_image.sh`. Do not write one.
