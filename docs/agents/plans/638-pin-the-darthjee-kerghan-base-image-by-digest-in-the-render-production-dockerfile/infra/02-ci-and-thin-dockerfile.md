# Wire CI and drop the thin Dockerfile

- `build-and-release`: add `attach_workspace: { at: . }` after `checkout`, so `release/kerghan-digest` is available. `requires` already lists `release-kerghan`.
- Update the comments of the job and of the `build-and-release` requirement in the workflow, and the `release-kerghan` comment about who consumes the digest.
- Delete `dockerfiles/production_kerghan/Dockerfile` (the folder goes with it).
- `scripts/bump_version.sh`: remove `RENDER_DOCKERFILE` and its rewrite block.
- Update the header comment of `bin/release_kerghan.sh` to name the Render deploy as a second consumer of the digest file.

## Files to Change
- `.circleci/config.yml` — workspace attachment and comments.
- `dockerfiles/production_kerghan/Dockerfile` — deleted.
- `scripts/bump_version.sh` — drop the Render Dockerfile rewrite.
- `bin/release_kerghan.sh` — comment only.
