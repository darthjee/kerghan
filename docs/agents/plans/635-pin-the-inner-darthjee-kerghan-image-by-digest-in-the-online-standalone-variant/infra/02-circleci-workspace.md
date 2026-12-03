# Hand the digest over in CircleCI

In `.circleci/config.yml`:

- `release-kerghan`: add `persist_to_workspace` (`root: .`, `paths: [release/kerghan-digest]`) after the release run.
- `release-kerghan-standalone`: add `attach_workspace: {at: .}` after `checkout`, before the release run. Keep its existing `persist_to_workspace` of `release/standalone-digests`. `release-kerghan-assets` attaches the merged workspace and ignores the extra file.
- Update both jobs' comments: the digest is passed on, and the standalone image pins it.

## Files to Change
- `.circleci/config.yml`: persist in `release-kerghan`, attach in `release-kerghan-standalone`, comments
