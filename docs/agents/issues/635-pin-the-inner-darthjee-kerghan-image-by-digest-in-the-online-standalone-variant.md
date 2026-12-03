# Issue: Pin the inner darthjee/kerghan image by digest in the online standalone variant

## Description

Pin the inner `darthjee/kerghan` image of the **online** `darthjee/kerghan-standalone` variant by its multi-arch index digest, the same way the external inner images (`TENT_IMAGE`, `MYSQL_IMAGE`, `MYSQL_LEGACY_IMAGE`, `LOGS_IMAGE`) already are. Spun off from #626 (Pin the outer kerghan-standalone image by digest in the client), where it was out of scope; #615 left this image out because this repository builds it.

## Problem

The online variant pulls `darthjee/kerghan:${KERGHAN_VERSION}` by **tag** on first boot (`standalone/vault/docker-compose.yml`, with `KERGHAN_VERSION` written to `/vault/.env` by `dockerfiles/kerghan_standalone/Dockerfile`). Tags are mutable, so re-pushing a release tag of `darthjee/kerghan` changes what online standalone users run, even once the outer image is pinned by digest (#626). The offline variant is not affected at runtime: it ships the inner image as a tarball inside the outer image. Its tarball is saved by tag, though, at release time.

## Expected Behavior

- The online image's `/vault/.env` holds `KERGHAN_IMAGE=darthjee/kerghan:<tag>@sha256:<index digest>`, where the digest is exactly what `release-kerghan` pushed. Its inner `kerghan` container runs those bytes.
- The offline image holds `KERGHAN_IMAGE=darthjee/kerghan:<tag>`. Its `kerghan.tar` was saved from the pinned digest.
- A release cannot ship an unpinned inner image. Local builds without a digest keep working, unpinned.

## Solution

### Digest source

`bin/release_kerghan.sh` records the multi-arch index digest it pushed, with buildx `--metadata-file` (`containerimage.digest`), the same way `bin/release_kerghan_standalone.sh` already records its own. It writes the digest to `release/kerghan-digest` (`kerghan=sha256:<digest>`) and fails unless the value is a `sha256:<64 hex>` digest. The `release-kerghan` job persists the file to the CircleCI workspace, and `release-kerghan-standalone` attaches the workspace and reads the file. Before it persists `release/standalone-digests`, `bin/release_kerghan_standalone.sh` fails if the file is missing or the digest has the wrong shape.

Rejected: `docker buildx imagetools inspect darthjee/kerghan:<tag>` inside the standalone job. It reads the tag again later, so a tag re-pushed between the two jobs would be pinned without anyone noticing. The metadata file pins exactly what `release-kerghan` pushed.

`release_kerghan.sh` gets the same `BASH_SOURCE` guard as `release_kerghan_standalone.sh`, so `scripts/test/release_kerghan.bats` can source it and test the digest recording.

### `/vault/.env` and compose

- `KERGHAN_IMAGE` replaces `KERGHAN_VERSION` in `/vault/.env`. Online it is `darthjee/kerghan:<tag>@sha256:<digest>`. The offline stage's existing `sed` strips the digest, leaving `darthjee/kerghan:<tag>`, which matches the tag of the `kerghan.tar` tarball. Both variants then come from the same line, like the other `*_IMAGE` values.
- In `standalone/vault/docker-compose.yml`, the `kerghan` service becomes `image: ${KERGHAN_IMAGE}`.
- `KERGHAN_IMAGE` joins the documented `*_IMAGE` escape hatch: setting it in `kerghan.env` overrides the pinned reference, and the user then runs an unpinned image at their own responsibility. Overriding `KERGHAN_VERSION` through `kerghan.env` was never documented, so dropping it from `/vault/.env` doesn't break any documented behavior.
- `save_images` saves the offline tarball from the pinned reference, using `save_shipped_image "$arch" "darthjee/kerghan:$version@$digest" kerghan`. That function already pulls the per-arch manifest from the pinned index, re-tags it as the plain `<repo>:<tag>`, and requires a multi-arch index.
- `standalone/scripts/smoke_test.sh`:
  - `check_vault_env` allows `KERGHAN_IMAGE` and no longer allows `KERGHAN_VERSION`.
  - The expected app version comes from the tag of `KERGHAN_IMAGE`.
  - `check_offline` checks the plain `KERGHAN_IMAGE` value.
  - In the online variant, `check_repo_digest` also covers the `kerghan` service when `KERGHAN_IMAGE` carries a digest. That reference comes from `/vault/.env`, because `darthjee/kerghan` is not in the `images` file.
- Docs to update: `docs/agents/standalone/inner-stack.md` (the service table, the `/vault/.env` example, the line "`KERGHAN_VERSION` stays a tag", and the override section), the image-variable list in the `docs/agents/specs.md` standalone entry, `docs/agents/environment-variables` (standalone), and `docs/agents/architecture/infra/releases.md` (the new workspace hand-off).

### Unpinned builds

- In the Dockerfile, the `KERGHAN_VERSION` build arg stays and a new `KERGHAN_DIGEST` build arg is optional, defaulting to empty:
  - Empty: `KERGHAN_IMAGE=darthjee/kerghan:${KERGHAN_VERSION}` (unpinned). Local `make` builds and the Makefile smoke run use this, with `KERGHAN_VERSION=latest`.
  - Set: it must match `^sha256:[0-9a-f]{64}$` or the build fails, and then `KERGHAN_IMAGE=darthjee/kerghan:${KERGHAN_VERSION}@${KERGHAN_DIGEST}`.
- The release script makes the digest mandatory: `bin/release_kerghan_standalone.sh` always passes `--build-arg KERGHAN_DIGEST=<digest>` to both builds and fails before building if it has no valid digest.

### Testing

- `scripts/test/release_kerghan.bats`: the push uses `--metadata-file`, and `release/kerghan-digest` is written. The script fails on a missing or malformed `containerimage.digest`.
- `scripts/test/release_kerghan_standalone.bats`:
  - The script fails without a valid `release/kerghan-digest`.
  - Both builds receive `KERGHAN_DIGEST`.
  - `save_images` saves `kerghan` from the pinned reference.
- Smoke test: the `/vault/.env` checks above. The release smoke run only covers the offline image, so the online `check_repo_digest` for `kerghan` runs when the smoke test is run locally against an online build.

### Out of scope

- The Render production image: `dockerfiles/production_kerghan/Dockerfile` also builds `FROM darthjee/kerghan:<version>` by tag. Tracked in #638.

## Benefits

- Re-pushing a `darthjee/kerghan` release tag can no longer change what an online standalone install runs.
- Every inner image of both variants is pinned to the bytes the release produced.
