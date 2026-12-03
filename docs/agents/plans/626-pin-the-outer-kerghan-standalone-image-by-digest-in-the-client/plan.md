# Plan: Pin the outer kerghan-standalone image by digest in the client

Issue: [626-pin-the-outer-kerghan-standalone-image-by-digest-in-the-client.md](../../issues/626-pin-the-outer-kerghan-standalone-image-by-digest-in-the-client.md)

## Overview

The release captures the multi-arch index digests of `darthjee/kerghan-standalone:<tag>` and `:<tag>-offline` while it pushes them, and smoke-tests the offline image by that digest. It hands both digests to the assets job through the CircleCI workspace. The assets job stamps them into the **staged copy** of the client before computing `SHA256SUMS`. The client appends `@<digest>` to the pinned image reference when it is stamped, and falls back to the tag otherwise. The drift checks in `up` and `diagnose` share one digest-aware comparison.

## Agents involved

- [infra](infra.md): release scripts, CircleCI wiring, release tests and docs.
- [standalone](standalone.md): client stamp lines, `image_ref`, drift comparison, bats tests and docs.

## Shared contracts

1. **Client stamp lines** (standalone owns them, infra stamps them). Two lines in `standalone/bin/kerghan`, placed right after `KERGHAN_VERSION="x.y.z"`, empty in the repository:
   ```sh
   KERGHAN_IMAGE_DIGEST=""
   KERGHAN_IMAGE_DIGEST_OFFLINE=""
   ```
   - Each must match `^KERGHAN_IMAGE_DIGEST(_OFFLINE)?="(sha256:[0-9a-f]{64})?"$` and appear exactly once.
   - A stamped value is `sha256:<64 lowercase hex>`: the multi-arch **index** digest of `darthjee/kerghan-standalone:<tag>` (online) and `:<tag>-offline` (offline).
   - `scripts/bump_version.sh` never touches them.
2. **Digests file** (infra produces and consumes it). Path `release/standalone-digests`, relative to the repository root, persisted to the CircleCI workspace with that same relative path. Exactly two lines:
   ```
   online=sha256:<64 hex>
   offline=sha256:<64 hex>
   ```
3. **Reference format** the client pulls and runs: `darthjee/kerghan-standalone:<tag>[-offline]@sha256:<digest>`. The tag is always kept, because the version and downgrade logic parses it from `.Config.Image`. Vault passes `--image` through unchanged (verified in darthjee/vault `cli/lib/args.sh` and `cli/lib/container.sh`).

## Order

The two agents can work in parallel. infra's `stage()` stamp relies on contract 1's exact line shape, and its tests use a fixture client containing those lines. They do not wait for the standalone change.
