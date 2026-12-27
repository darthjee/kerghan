# Issue: Add a release script: bump, PR, merge, tag and GitHub release

## Description
Add `scripts/release.sh`, one command that releases Kerghan: version bump, PR, CI wait, squash merge, tag and GitHub release. It follows the structure of Pidgey's release script.

The script never deploys or publishes by itself: it pushes the tag, and CircleCI does the rest.

## Problem
Releasing Kerghan is manual: run `scripts/bump_version.sh`, open a PR, wait for CI, merge, tag and create the GitHub release by hand.

## Expected Behavior
`scripts/release.sh [X.Y.Z] [--yes] [--dry-run] [--help]`

There is a single release target (one `X.Y.Z` tag), so there are no target flags.

1. **Preflight**: clean tree (untracked files count), `git` and an authenticated `gh` present, `git fetch --prune --tags origin` works.
2. **Branch**: create `release/X.Y.Z` from `origin/main`.
3. **Bump**: run `scripts/bump_version.sh X.Y.Z` and commit. Without an argument, the version is the README "Next Release" (as read from `origin/main`).
4. **PR**: push and open it with `gh`.
5. **Wait for CI on the PR**: the `test` check run must have succeeded, and every other check and status must be finished and passing.
6. **Confirm and squash merge**, pinned to the head seen green (`--match-head-commit`).
7. **Wait for CI on the merge commit** in `main`.
8. **Confirm and tag** that commit as `X.Y.Z`, and push the tag.
9. **Create the GitHub release** for the tag, with generated notes.

Rules:

- No confirmation input means "no".
- `--dry-run` stops after the local commit: no push, PR, merge, tag or release.
- `--yes` skips both confirmations. The help must say this includes the tag, which deploys and publishes.
- A failed `gh` query is retried and never read as green.
- Poll every 30 s, with a 30 min timeout per wait. Stop early on a red check, a conflict or a closed PR.
- An existing tag is never moved; a tag already on the right commit is skipped.
- An existing GitHub release is left as it is.
- Only the user's own `gh` and `git` authentication is used; no token is read or stored.
- On exit, success or failure, the user's original checkout is restored.

Edge cases:

- The version must be `X.Y.Z` and higher than the latest tag, checked before anything changes. An older version would move the `latest` Docker tags backwards.
- A leftover `release/X.Y.Z` branch or open release PR stops the script with a message.
- `main` moving while the script runs does not matter: the tag goes on the PR's merge commit, read from GitHub.
- On any failure the script prints the reason, the PR URL and the manual steps left.
- Exit codes: `1` general, `2` arguments, `3` CI failed, `4` conflicts, `5` cannot merge or timed out.

## Solution
Owner: `infra` agent.

### Structure
- `scripts/release.sh` only sources the parts and runs `main`.
- `scripts/release/` holds one concern per file: `args.sh`, `preflight.sh`, `branch.sh`, `pr.sh`, `checks.sh`, `merge.sh`, `main_ci.sh`, `tags.sh`, `github_release.sh`.
- `checks.sh` is pure (it classifies lines of text, no `gh` call).
- All parts are sourced before the first `git checkout`, and the entry point ends with `{ main "$@"; exit; }`.
- Must run on bash 3.2 (macOS).

### GitHub release and `latest`
The `release-kerghan-assets` job uploads the client assets long after the tag is pushed. The installer one-liner downloads from `releases/latest/download/`, so a release marked `latest` before its assets exist breaks the installer. So:

- The script creates the release with `--latest=false`.
- `bin/release_kerghan_assets.sh` also creates it that way when it is missing, and marks it latest after the upload, only if its tag is the highest version.

### Portability
`scripts/bump_version.sh` uses the BSD-only `sed -i ''`; make it work with both BSD and GNU/BusyBox `sed`, so tests can run it. Its arguments do not change.

### Testing
- A bats suite in `scripts/test/` with stubbed `gh` and a local `git` remote, run by the `scripts_tests` CI job.
- The same suite also runs on bash 3.2, in CI and through `docker-compose` (today the bash 3.2 job and service only cover `standalone/`).
- Add `git` to `dockerfiles/scripts_tests/Dockerfile`.
- The `latest` change is covered in `release_kerghan_assets.bats`.

### Documentation
Document the script and the manual release steps (for when it cannot be used) in `docs/agents/architecture/infra/releases.md`, and update `docs/agents/folder-structure.md`.

### Out of scope
- Resuming a release that stopped halfway: finish by hand.
- Waiting for the tag pipeline (deploy and publish).
- Client packages and registry waits.

### Alternatives considered
- A CI job that releases: rejected, it needs a token able to merge and push tags, stored in CI.
- A release tool such as release-please: rejected, it does not fit the tag-driven pipeline and `bump_version.sh`.

## Benefits
One command to release, with the merge and tag gated on CI, and an installer that keeps working while a release is being published. The manual release keeps working, and no tag pattern or CI trigger changes.
