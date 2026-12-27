# Tag and GitHub release
- `tags.sh`: confirm, tag the PR's merge commit as `X.Y.Z`, push with `git push --no-follow-tags origin refs/tags/X.Y.Z`. Never move a tag; skip one already on that commit; stop on one elsewhere.
- `github_release.sh`: leave an existing release as it is; otherwise `gh release create X.Y.Z --verify-tag --title X.Y.Z --generate-notes --latest=false`. If it fails, print the command to run by hand.

## Files to Change
- `scripts/release/tags.sh`, `github_release.sh` — new
- `scripts/release.sh` — source and call them
- `scripts/test/release.bats` — cases, including a full run
