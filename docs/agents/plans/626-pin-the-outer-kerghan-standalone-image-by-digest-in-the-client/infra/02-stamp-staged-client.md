# Stamp the staged client

In `bin/release_kerghan_assets.sh`:

- Add `DIGESTS_FILE=release/standalone-digests` and a reader that fails clearly when the file is missing, or when either key is missing or not `sha256:<64 hex>`.
- `stage()` copies the client to `$dir/kerghan` and then stamps the **staged copy only**. It replaces `^KERGHAN_IMAGE_DIGEST=""$` and `^KERGHAN_IMAGE_DIGEST_OFFLINE=""$` with the online/offline digests, using a sed that is portable between GNU and BusyBox (write to a temp file and move it; no `-i` differences). Fail if either line was not found exactly once in the source client. `sha256sum` then runs on the stamped file, as today.
- `check_pins` keeps checking `KERGHAN_VERSION` on the repository client and installer. Add a check, after stamping, that the staged `kerghan` carries both digest lines with well-formed values. Never ship an unstamped client.
- Add the `BASH_SOURCE` guard (same as `release_kerghan_standalone.sh`) so bats can source the script.
- Update the header comment.

New `scripts/test/release_kerghan_assets.bats`, sourcing the script, with a fixture client containing the contract lines:
- `stage` stamps both digests into the staged copy and leaves `standalone/bin/kerghan` unchanged;
- `SHA256SUMS` matches the stamped file;
- a missing digests file, a malformed digest, or a client without the stamp lines fails;
- the existing `KERGHAN_VERSION` pin check still applies.

## Files to Change
- `bin/release_kerghan_assets.sh` — digests reader, stamping in `stage()`, staged-copy check, source guard.
- `scripts/test/release_kerghan_assets.bats` (new), plus a fixture under `scripts/test/fixtures/` and a `gh` stub if needed.
