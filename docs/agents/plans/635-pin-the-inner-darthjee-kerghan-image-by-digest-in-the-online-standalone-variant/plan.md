# Plan: Pin the inner darthjee/kerghan image by digest in the online standalone variant

Issue: [635-pin-the-inner-darthjee-kerghan-image-by-digest-in-the-online-standalone-variant.md](../../issues/635-pin-the-inner-darthjee-kerghan-image-by-digest-in-the-online-standalone-variant.md)

## Overview

`release-kerghan` records the multi-arch index digest it pushes for `darthjee/kerghan:<tag>`, and hands it to `release-kerghan-standalone` through the CircleCI workspace. The standalone build receives the digest as a `KERGHAN_DIGEST` build arg and writes `KERGHAN_IMAGE=darthjee/kerghan:<tag>@sha256:<digest>` into `/vault/.env` (in place of `KERGHAN_VERSION`). The inner compose file runs `${KERGHAN_IMAGE}`, and the offline tarball is saved from the same pinned reference. Local builds without a digest stay unpinned. Releases always pin.

## Agents involved

- [infra](infra.md): `bin/release_kerghan.sh`, `bin/release_kerghan_standalone.sh`, `.circleci/config.yml`, `scripts/test/`, release docs
- [standalone](standalone.md): `dockerfiles/kerghan_standalone/Dockerfile`, `standalone/vault/docker-compose.yml`, `standalone/scripts/smoke_test.sh`, standalone docs

## Shared contracts

1. **`release/kerghan-digest`** (never committed, `release/` is ignored): one line, `kerghan=sha256:<64 lowercase hex>`. It holds the `containerimage.digest` from the buildx `--metadata-file` of the `darthjee/kerghan` push. `bin/release_kerghan.sh` writes it, the `release-kerghan` job persists it to the workspace, and the `release-kerghan-standalone` job attaches the workspace at `.` and `bin/release_kerghan_standalone.sh` reads it.
2. **Build arg `KERGHAN_DIGEST`** of `dockerfiles/kerghan_standalone/Dockerfile` (`standalone` stage, inherited by `standalone-offline`):
   - Optional, default empty. An empty value means an unpinned build.
   - When non-empty, it must match `^sha256:[0-9a-f]{64}$`, or the build fails.
   - The release always passes it to both targets (`--build-arg KERGHAN_DIGEST=<digest>`), next to the existing `--build-arg KERGHAN_VERSION=<tag>`.
3. **`/vault/.env`**:
   - `KERGHAN_VERSION` is removed and `KERGHAN_IMAGE` added.
   - Online: `darthjee/kerghan:<KERGHAN_VERSION>@<KERGHAN_DIGEST>`, or `darthjee/kerghan:<KERGHAN_VERSION>` when the digest is empty.
   - Offline: `darthjee/kerghan:<KERGHAN_VERSION>`. The existing digest-stripping `sed` produces this, so the offline stage needs no change.
   - The key set becomes exactly `TENT_IMAGE`, `KERGHAN_IMAGE`, `LOGS_IMAGE`, `MYSQL_IMAGE` and `MYSQL_LEGACY_IMAGE`.
   - The inner compose `kerghan` service uses `image: ${KERGHAN_IMAGE}`.
4. **Offline tarball**: unchanged. It is `standalone/images/<arch>/kerghan.tar`, holding `darthjee/kerghan:<tag>` (plain tag), but it is now saved from `darthjee/kerghan:<tag>@<digest>`.
5. **Smoke test inputs**: unchanged. The script still takes `KERGHAN_VERSION` from its environment (the tag), and reads the pinned `kerghan` reference from `/vault/.env`'s `KERGHAN_IMAGE`.
