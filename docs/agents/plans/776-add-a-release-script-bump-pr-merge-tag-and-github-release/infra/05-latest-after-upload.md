# Mark latest after the assets upload
In `bin/release_kerghan_assets.sh`, `ensure_release` creates a missing release with `--latest=false`. After `upload`, run `gh release edit <tag> --latest` only when the tag is the highest `X.Y.Z` tag of the remote (`git ls-remote --tags`, because the CI checkout may not hold every tag). If the list cannot be read, fail the job. Compare versions numerically, without relying on GNU `sort -V`.

Releases made by hand must also use `--latest=false`.

## Files to Change
- `bin/release_kerghan_assets.sh` — the change and its header comment
- `scripts/test/release_kerghan_assets.bats` — highest tag, older tag, unreadable tags, `--latest=false`
