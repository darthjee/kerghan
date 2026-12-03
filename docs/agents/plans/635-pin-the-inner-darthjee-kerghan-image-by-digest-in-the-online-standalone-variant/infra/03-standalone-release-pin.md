# Pin the inner image in the standalone release

In `bin/release_kerghan_standalone.sh`:

- Add `KERGHAN_DIGEST_FILE=release/kerghan-digest` and `read_kerghan_digest`. It reads the `kerghan=` line and fails unless the value matches `DIGEST_PATTERN`. The message says the file comes from `release-kerghan` through the workspace. `read_digest` could be generalized to take a file instead.
- In `release()`, read the digest right after `require_pins`, before `setup_builder`, so a missing digest stops the release before any Docker command. Pass it to `save_images` and `build_push`.
- `save_images <version> <digest>`: save `kerghan` with `save_shipped_image "$arch" "darthjee/kerghan:$version@$digest" kerghan`. That function requires a multi-arch index, pulls the per-arch manifest from the pinned index, and re-tags it as `darthjee/kerghan:<version>`, so `kerghan.tar` keeps its plain tag.
- `build_push <repo> <version> <digest>`: add `--build-arg "KERGHAN_DIGEST=$digest"` to both `docker buildx build` calls.
- Update the header comment. Replace "darthjee/kerghan, built by this repository, is used by tag" with a description of the digest hand-off.

Tests, in `scripts/test/release_kerghan_standalone.bats`:
- `save_images` saves `darthjee/kerghan:1.2.3@sha256:...` through the guarded path. Replace the "never the kerghan tag" test: the kerghan reference is now guarded too.
- `build_push` passes `KERGHAN_DIGEST` to both builds.
- `release` fails before any Docker command when `release/kerghan-digest` is missing, empty or malformed.
- `release` passes the read digest through.

## Files to Change
- `bin/release_kerghan_standalone.sh`: `read_kerghan_digest`, `save_images`, `build_push`, `release`, header comment
- `scripts/test/release_kerghan_standalone.bats`: updated and new tests
