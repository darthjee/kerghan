# Switch the rsync pins to wildcards

Replace the exact rsync pins with per-image wildcard patterns, and quote the package argument so the shell passes `*` to apt.

- `bin/image.sh`, `build_args`:
  - `kerghan-base` and `vite_kerghan-base`: `--build-arg "RSYNC_VERSION=3.2.7-1+deb12u*"`
  - `circleci_kerghan-base`: `--build-arg "RSYNC_VERSION=3.2.*"` (noble moved to upstream 3.2.8; see the issue)
  - `production_kerghan-base`: unchanged (`RSYNC_VERSION=`).
  The values are already inside double quotes in the `BUILD_ARGS` array, and the array is expanded quoted, so no glob expansion happens in `bin/image.sh`. Confirm that `"${BUILD_ARGS[@]}"` is used where the array is passed to `docker build`.
- `dockerfiles/base/Dockerfile`: change `rsync=$RSYNC_VERSION` to `"rsync=$RSYNC_VERSION"` in the `RUN` that installs rsync. Update the comment above `ARG RSYNC_VERSION`: it is an apt version pattern set per image in `bin/image.sh` (`build_args`), with a wildcard on the distro build, and an empty value means rsync is not installed.
- `scripts/test/image.bats`: add a test that runs `build` for `circleci_kerghan-base` and for `kerghan-base` with the docker stub. It asserts that the logged `docker build` call carries `RSYNC_VERSION=3.2.*` and `RSYNC_VERSION=3.2.7-1+deb12u*` respectively, passed literally (not glob-expanded). Follow the existing `image_sh` helper and stub log conventions. If the helper hardcodes `kerghan-base`, extend it to take the image name rather than duplicating it. Run with `docker-compose run --rm scripts_tests`.

## Files to Change

- `bin/image.sh` — wildcard `RSYNC_VERSION` values for the three images that install rsync.
- `dockerfiles/base/Dockerfile` — quote `"rsync=$RSYNC_VERSION"`; update the `ARG RSYNC_VERSION` comment.
- `scripts/test/image.bats` — regression test that the per-image wildcard build args reach `docker build` unexpanded.
