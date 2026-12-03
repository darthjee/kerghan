# Standalone Plan: Pin the outer kerghan-standalone image by digest in the client

Main plan: [plan.md](plan.md)

## Shared contracts

- **Produces** the client stamp lines in `standalone/bin/kerghan`, placed right after `KERGHAN_VERSION="x.y.z"`, each exactly once, empty in the repository:
  ```sh
  KERGHAN_IMAGE_DIGEST=""
  KERGHAN_IMAGE_DIGEST_OFFLINE=""
  ```
  The release (infra) replaces the empty values with `sha256:<64 lowercase hex>` in the released copy only. Keep this exact line shape: no extra spaces, no `readonly`/`export`, double quotes.
- **Reference format**: `darthjee/kerghan-standalone:<tag>[-offline]@sha256:<digest>`. Always keep the tag.

## Steps

- [01 — Stamp lines and digest-aware image_ref](standalone/01-image-ref.md)
- [02 — Digest-aware drift comparison for up and diagnose](standalone/02-drift-comparison.md)
- [03 — Client docs](standalone/03-docs.md)

## CI Checks

- `standalone/test`: `docker-compose run --rm standalone_tests` (CI job: `standalone_tests`).
- `standalone/test` on bash 3.2: `docker-compose run --rm standalone_tests_bash32` (CI job: `standalone_tests_bash32`). Everything must stay bash 3.2 compatible.

## Notes

- No new command, flag or `configure` key, so the completion sync tests should not need changes.
- `kerghan update` needs no logic change. After the handoff, the new client's `image_ref` already carries its own digests. Its downloaded-stamp check keeps validating only the `KERGHAN_VERSION` line.
- `install.sh` does not pull the image, so it has no change.
