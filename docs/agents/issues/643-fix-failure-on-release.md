# Issue: Fix Failure on release

## Description

The `release-circleci_kerghan-base` and `release-circleci_kerghan-base-arm64` jobs fail when building `dockerfiles/base/Dockerfile`:

```
E: Version '3.2.7-1ubuntu1.5' for 'rsync' was not found
ERROR: failed to build: failed to solve: process "/bin/bash -exo pipefail -c if [ -n \"$RSYNC_VERSION\" ]; then apt-get update && apt-get install -y --no-install-recommends rsync=$RSYNC_VERSION && rm -rf /var/lib/apt/lists/*; fi" did not complete successfully: exit code: 100
```

Both jobs then try to tag and push an image that was never built (`No such image: darthjee/circleci_kerghan-base:latest[-arm64]`), so `circleci_kerghan-base:0.1.3` was never published. The other three `*-base` images (`kerghan-base`, `vite_kerghan-base`, `production_kerghan-base`) did publish `0.1.3` for amd64 and arm64.

## Problem

`bin/image.sh` (the `circleci_kerghan-base` case of `build_args`) pins `RSYNC_VERSION=3.2.7-1ubuntu1.5`, which `dockerfiles/base/Dockerfile` installs as `rsync=$RSYNC_VERSION`. Ubuntu's archive serves only the newest `-updates`/`-security` build of a package. Once a newer rsync build was published, the pinned version stopped resolving and `apt-get install` exits 100.

The newer build is not a 3.2.7 build: Ubuntu moved noble to upstream 3.2.8 (`3.2.8-0ubuntu0.24.04.1` in `noble-updates` and `noble-security`). The only 3.2.7 build left on noble is the base-pocket `3.2.7-1ubuntu1`, a stale build with no `.N` suffix. So no `3.2.7-1ubuntu1.*` pattern resolves, and `3.2.7-1ubuntu1*` would only match that stale build, until the archive drops it.

The pin was added on 2026-11-24 (#580) and broke nine days later, so exact patch-level apt pins on these images are fragile. The Debian pin `3.2.7-1+deb12u6` used by `kerghan-base` and `vite_kerghan-base` has the same risk: Debian also drops older `deb12uN` point builds.

## Expected Behavior

- All four `*-base` images build for amd64 and arm64, and the next tag publishes them as `0.1.4`.
- A newer distro patch build of rsync no longer breaks the release.
- The Debian images (`kerghan-base`, `vite_kerghan-base`) stay on upstream rsync 3.2.7.
- The Ubuntu noble image (`circleci_kerghan-base`) stays on upstream rsync 3.2.x (currently 3.2.8).
- `0.1.3` tags already on Docker Hub are left untouched.

### Verification

- Before merging, show that apt resolves each image's own pattern, for amd64 and arm64: build the three rsync targets locally with `bin/image.sh` (through docker, never on the host), or run `apt-get install --dry-run "rsync=<pattern>"` in the `node` (bookworm, `3.2.7-1+deb12u*`) and `circleci-node` (noble, `3.2.*`) parent images pinned in `images`.
  - Run arm64 with `--platform linux/arm64` and a fresh pull for each platform (remove the local image first). Re-pulling the same digest for a second platform fails with `cannot overwrite digest`, which is a Docker error, not an apt result.
  - On noble, `3.2.*` must select the current `-updates`/`-security` build (`3.2.8-…`), not the stale `3.2.7-1ubuntu1`.
  - If apt rejects a pattern, stop and report back rather than falling back to another approach.
- After merge, the next tag's `release-image` jobs (all four images, both arches) succeed and publish `0.1.4`. If they fail, rerun them, or use `FORCE_IMAGE_BUILD`, as described in `releases.md`.

## Solution

### Wildcard rsync pins

Pin rsync with a per-image apt version pattern instead of an exact package version. The change goes in `bin/image.sh`, `build_args`:

- `kerghan-base` and `vite_kerghan-base` (Debian bookworm): `RSYNC_VERSION=3.2.7-1+deb12u*`. This fixes upstream 3.2.7 and the deb12 revision, with a wildcard on the point build.
- `circleci_kerghan-base` (Ubuntu noble): `RSYNC_VERSION=3.2.*`. This fixes upstream 3.2, with a wildcard on the upstream patch and the distro build, because noble already moved from 3.2.7 to 3.2.8.
- `production_kerghan-base`: unchanged (`RSYNC_VERSION=` empty, rsync not installed).

In `dockerfiles/base/Dockerfile`, quote the package argument (`"rsync=$RSYNC_VERSION"`) so the shell passes the `*` to apt instead of glob-expanding it against files.

The Debian pattern stays distro-specific: if its parent image changes OS, the pin fails loudly instead of matching by accident. The noble pattern is not distro-specific, and that is an accepted trade-off: the parent images are digest-pinned in `images`, so an OS change is always a deliberate edit that gets reviewed.

### Base image version bump

Bump the four `*-base` entries in the root `version` file from `0.1.3` to `0.1.4`. This follows step 1 of "Base image versions" in `docs/agents/architecture/infra/releases.md`. The fix changes `bin/image.sh`, so `skip_if_unchanged` rebuilds all four images on the next tag. Keeping `0.1.3` would re-push three already-published tags with changed content, which `releases.md` forbids ("Never publish changed content under an existing version"). `0.1.3` stays as published, with no `circleci_kerghan-base` variant.

Consumers (`.circleci/config.yml`, `dockerfiles/kerghan_standalone/Dockerfile`, and the docs that name the pulled tag) stay on `0.1.2`. Nothing uses `0.1.3`. Moving them to `0.1.4` once the next tag publishes it is a follow-up change, not part of this issue.

### Documentation

Document the apt pinning policy in the "Shared base Dockerfile" section of `docs/agents/architecture/infra/releases.md`. Cover the per-image patterns (Debian: upstream 3.2.7 plus the deb12 revision prefix; noble: upstream 3.2.x, because Ubuntu moved noble to 3.2.8), the wildcard on the build, the quoted argument, and the reasons for each.

### Out of scope

- Changing the base OS of any image (for example moving the `circleci_node` parent off Ubuntu).
- Other apt packages or image digest pins in the root `images` file, unless they fail the same way.
- `production_kerghan-base`, which installs no rsync.
- Moving consumers to `0.1.4` (follow-up after the next tag).

### Edge cases

- **Arch and build-day drift.** With a wildcard pin, amd64 and arm64 (or two builds on different days) can resolve to different builds of rsync. This is accepted: each published tag is immutable, and on Debian the upstream version is still fixed.
- **Upstream patch drift on noble.** `3.2.*` also accepts a future 3.2.9 if Ubuntu ships one to noble. This is accepted for the same reason: it is a signed distro update within the 3.2 series, and each published tag is immutable.

### Performance & security

- **Security fixes:** the wildcard pins take in distro security builds of rsync (`deb12uN` on Debian, any noble 3.2.x build) at each image release. The exact pin would have kept rsync on one build even after a security fix.
- **Supply chain:** unchanged. apt still installs only from the distro archives the images already trust, and checks their signatures. The pin only widens which signed revision is accepted.
- **Shell globbing:** the quoted argument means a file in the working directory that matches the pattern cannot change it.
- **Performance:** no effect on build time or image size.

### Alternatives considered

- **Bump the exact pin** to the currently served build (`3.2.8-0ubuntu0.24.04.1` on noble): rejected, it breaks again on the next distro security update (the original pin lasted nine days).
- **`3.2.7-1ubuntu1*` on noble:** rejected, it only matches the stale base-pocket build `3.2.7-1ubuntu1`, which misses the security fixes and breaks once the archive drops it.
- **`3.2.7-1ubuntu1.*` on noble** (the first plan): rejected, verification showed it matches nothing on noble.
- **Drop the pin** and install any rsync behind a boolean flag: rejected, the version then drifts without anyone noticing.
- **Keep exact pins and add a CI check** that the pin still resolves: rejected, it finds the break earlier but still needs a manual bump every time.

## Benefits

- Unblocks the `circleci_kerghan-base` release (and with it the `0.1.4` base images).
- Distro security updates to rsync stop breaking releases, and the images pick them up.
- Published tags stay immutable, as `releases.md` requires.
