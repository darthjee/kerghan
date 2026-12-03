# Hand the digests over in CircleCI

In `.circleci/config.yml`:

- `release-kerghan-standalone`: after the release step, `persist_to_workspace` with `root: .` and `paths: [release/standalone-digests]`.
- `release-kerghan-assets`: `attach_workspace` with `at: .` after `checkout`, before the release step, so `release/standalone-digests` sits at the repository-relative path the script reads.
- Update the comments above both jobs: the assets job now stamps the digests built and smoke-tested by the standalone job.

## Files to Change
- `.circleci/config.yml` — workspace persist/attach and comments.
