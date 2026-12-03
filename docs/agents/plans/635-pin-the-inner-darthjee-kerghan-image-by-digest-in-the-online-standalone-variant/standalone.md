# Standalone Plan: Pin the inner darthjee/kerghan image by digest in the online standalone variant

Main plan: [plan.md](plan.md)

## Shared contracts

- **Consume** the build arg `KERGHAN_DIGEST`:
  - optional, default empty, which means an unpinned build;
  - when set, it must match `^sha256:[0-9a-f]{64}$`, or the build fails;
  - the release (infra) always passes it to both targets, next to `KERGHAN_VERSION`.
- **Produce** in `/vault/.env`:
  - `KERGHAN_IMAGE=darthjee/kerghan:<KERGHAN_VERSION>[@<KERGHAN_DIGEST>]` instead of `KERGHAN_VERSION`;
  - the offline variant holds the plain `darthjee/kerghan:<KERGHAN_VERSION>`, through the existing digest-stripping `sed`;
  - the key set is exactly `TENT_IMAGE`, `KERGHAN_IMAGE`, `LOGS_IMAGE`, `MYSQL_IMAGE` and `MYSQL_LEGACY_IMAGE`.
- **Rely on** `kerghan.tar` still holding `darthjee/kerghan:<tag>` (plain tag), now saved from the pinned digest.

## Steps

- [01 — Write KERGHAN_IMAGE in the Dockerfile](standalone/01-dockerfile-kerghan-image.md)
- [02 — Run KERGHAN_IMAGE in the inner compose file](standalone/02-compose-kerghan-image.md)
- [03 — Smoke test](standalone/03-smoke-test.md)
- [04 — Standalone docs](standalone/04-standalone-docs.md)

## CI Checks

- `standalone/`: `bats standalone/test` through docker-compose (CI jobs: `standalone_tests`, `standalone_tests_bash32`)
- Image and smoke check: `make` standalone build plus smoke (`KERGHAN_VERSION=latest`, unpinned path). The pinned online path only runs when built with `--build-arg KERGHAN_DIGEST=<a real digest of darthjee/kerghan:<tag>>`.

## Notes

- `standalone/bin/kerghan`'s `KERGHAN_VERSION`, `image-tag` and `KERGHAN_IMAGE_DIGEST*` refer to the **outer** image and are unaffected.
- `KERGHAN_VERSION` in `kerghan.env` was never a documented override. After this change it no longer affects the inner image. `KERGHAN_IMAGE` becomes the documented escape hatch, like the other `*_IMAGE` variables.
- Upgrading needs no user action: `/vault/.env` ships inside the image.
