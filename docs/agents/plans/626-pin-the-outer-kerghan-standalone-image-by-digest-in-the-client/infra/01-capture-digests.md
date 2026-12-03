# Capture the pushed index digests

In `bin/release_kerghan_standalone.sh`:

- `build_push` passes `--metadata-file <tmp file>` to each of the two `docker buildx build --push` calls (online `standalone` target, offline `standalone-offline` target). It reads `containerimage.digest` from each file with `jq -r '."containerimage.digest"'`. That value is the pushed multi-arch index digest.
- Validate each digest against `^sha256:[0-9a-f]{64}$`, failing with a clear message otherwise.
- Write `release/standalone-digests` (`mkdir -p release`) with exactly `online=<digest>` and `offline=<digest>`. Add small helpers, e.g. `write_digests` and `read_digest <online|offline>`, so `smoke` and the tests can use them.
- `smoke` pulls and tests the offline image **by digest**: `docker pull --platform linux/amd64 "$repo:$version-offline@<offline digest>"` and `IMAGE="$repo:$version-offline@<offline digest>"` for `standalone/scripts/smoke_test.sh`. Check that `smoke_test.sh` uses `IMAGE` only as a reference for docker (pull/run/inspect) and makes no assumption that the reference ends in a tag. If it does, adapt it.
- `inspect` additionally prints the two digests from the file.
- Update the header comment to describe the digest output.

Tests in `scripts/test/release_kerghan_standalone.bats` (the `docker` stub in `scripts/test/stubs` may need to write a metadata file when it sees `--metadata-file`):
- the digests file holds both digests taken from the metadata files;
- a missing or malformed `containerimage.digest` fails the release;
- the smoke step pulls and tests `<repo>:<tag>-offline@<digest>`.

## Files to Change
- `bin/release_kerghan_standalone.sh` — metadata-file capture, digests file, smoke by digest, inspect.
- `scripts/test/release_kerghan_standalone.bats`, `scripts/test/helpers/release_standalone.bash`, `scripts/test/stubs/docker` — coverage for the above.
- `standalone/scripts/smoke_test.sh` — only if it cannot take a digest reference as `IMAGE`.
- `.gitignore` — ignore `release/` if needed.
