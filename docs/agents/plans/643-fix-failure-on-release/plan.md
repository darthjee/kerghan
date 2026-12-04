# Plan: Fix Failure on release

Issue: [643-fix-failure-on-release.md](../../issues/643-fix-failure-on-release.md)

## Overview

Replace the exact rsync apt pins in `bin/image.sh` with per-image patterns that match any distro build: `3.2.7-1+deb12u*` on the Debian bookworm images and `3.2.*` on the Ubuntu noble image, which Ubuntu moved to rsync 3.2.8. Quote the package argument in `dockerfiles/base/Dockerfile`. Bump the four `*-base` images to `0.1.4`, because three of them already published `0.1.3`. Document the pinning policy. All the work is in the infra agent's scope.

See [infra.md](infra.md) for the full plan.
