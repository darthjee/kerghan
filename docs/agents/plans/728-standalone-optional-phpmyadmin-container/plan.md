# Plan: Standalone: optional phpMyAdmin container

Issue: [728-standalone-optional-phpmyadmin-container.md](../../issues/728-standalone-optional-phpmyadmin-container.md)

## Overview

Add a `phpmyadmin` service to the inner compose stack, gated by a Compose profile that the `kerghan` client turns on with `COMPOSE_PROFILES`. The client gets three settings and a `--[no-]phpmyadmin` flag, and publishes a second port only when the feature is on. The image is pinned in `images` like every other inner image, and is not bundled in the offline variant.

## Agents involved

- [infra](infra.md)
- [standalone](standalone.md)

## Shared contracts

- **Pin (infra produces, standalone consumes):** the root `images` file holds the key `phpmyadmin`:
  `phpmyadmin=phpmyadmin:5.2.3@sha256:d83e1d3f616cee67a335bcf51010e3c2f62ada3d0afc9a9f6b765873c75e126a`.
  The standalone image build fails without it, so infra's Step 1 comes before any image build or smoke test.
- **Image variable (standalone produces):** `PHPMYADMIN_IMAGE` in `/vault/.env`, written from that pin. Online: the full digest reference. Offline: the plain tag, with no tarball for it.
- **Offline bundle:** `bin/release_kerghan_standalone.sh` requires the pin but never saves a `phpmyadmin.tar`.
- **Prose copies:** `scripts/bump_image.sh --check` verifies every `phpmyadmin:<tag>` in the docs, so both agents write it as `phpmyadmin:5.2.3`.
