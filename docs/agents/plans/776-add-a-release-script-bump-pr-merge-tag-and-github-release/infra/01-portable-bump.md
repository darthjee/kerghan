# Portable version bump
`scripts/bump_version.sh` uses `sed -i ''`, which only works with BSD `sed`. Replace it with a helper that writes to a temporary file and copies the content back (keeping the file mode), so it runs on macOS and BusyBox. Arguments and output stay the same.

Add a bats suite that runs it in a temporary git repository with copies of every file it edits, with and without a version argument, and running it twice.

## Files to Change
- `scripts/bump_version.sh` — portable in-place edits
- `scripts/test/bump_version.bats` — new
