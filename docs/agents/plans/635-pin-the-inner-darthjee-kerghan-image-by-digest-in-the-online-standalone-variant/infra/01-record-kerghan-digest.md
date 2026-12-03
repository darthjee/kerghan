# Record the darthjee/kerghan digest

In `bin/release_kerghan.sh`:

- Add `--metadata-file <tmp>/kerghan.json` to the `docker buildx build ... --push` call.
- Read `containerimage.digest` from that file with `jq`. Fail unless it matches `^sha256:[0-9a-f]{64}$`, with a message naming the file and the value.
- Write `kerghan=<digest>` to `release/kerghan-digest` (`mkdir -p release`).
- Mirror `metadata_digest` from `bin/release_kerghan_standalone.sh`. The two scripts don't share a library, so a small copy is fine. Document in the header comment that the file is never committed.
- Add the same `if [ "${BASH_SOURCE[0]}" = "$0" ]` guard around the action dispatch that `release_kerghan_standalone.sh` has, so bats can source the script.
- Keep the `imagetools inspect` print, and also print the recorded digest.

Tests, in `scripts/test/release_kerghan.bats`, with docker stubbed as today:
- the build is called with `--metadata-file`, and `release/kerghan-digest` holds `kerghan=sha256:...`;
- a missing digest, an empty one, or one with the wrong shape fails the release;
- the existing pin tests keep passing.

Check whether the docker stub needs to write a metadata file when it sees `--metadata-file`. `release_kerghan_standalone.bats` already supports this, so reuse that mechanism.

## Files to Change
- `bin/release_kerghan.sh`: metadata file, digest validation, `release/kerghan-digest`, `BASH_SOURCE` guard, header comment
- `scripts/test/release_kerghan.bats`: tests for the digest recording
- `scripts/test/stubs/docker`: only if it can't already emit a metadata file for this build
