# CI check, weekly drift workflow and docs

- **`scripts_tests`:** replace the "Tent pins in sync" step (`scripts/bump_tent.sh --check`) with "Image pins in sync" (`scripts/bump_image.sh --check`). Update the job's comment.
- **Drift workflow:**
  - Add a job, e.g. `image_drift`, that runs `scripts/bump_image.sh --drift` on an executor with the docker CLI and buildx (a machine executor, or a docker executor with the buildx plugin; no daemon is needed for `imagetools inspect`). It runs **anonymously**: no `context`, no `DOCKER_HUB_*`, no SSH keys, no GitHub token.
  - Add a workflow that runs only for the scheduled trigger, e.g. gated with `when: { equal: [ scheduled_pipeline, << pipeline.trigger_source >> ] }` and a pipeline parameter or schedule name. Gate the existing workflows so they **do not** run on that trigger.
  - Document that the weekly schedule itself is created in CircleCI project settings, and that a red run is the drift report.
- **Docs:**
  - `docs/agents/architecture/infra/ci-setup.md`: replace the "Tent pin" section with an "Image pins" section (the `images` file, `bump_image.sh` usage, the wrappers, the multi-arch guard, the drift policy: report, don't fail PRs; bump deliberately; security patches arrive through bumps).
  - `ci-jobs.md`: the `scripts_tests` step and the new drift job.
  - `releases.md`: the release script reads `images`, and base versions bump when the pinned base inputs change.
  - `docs/agents/architecture/security.md`: what digest pinning protects against and what it does not; the privileged `binfmt` is now pinned; the Tent recheck pin keeps moving by hand.
  - `docs/agents/folder-structure.md`: the new root `images` file.
  - `.claude/agents/infra.md` scope: add `images` next to `version`.

## Files to Change

- `.circleci/config.yml` — the `scripts_tests` step, the `image_drift` job and the scheduled-only workflow, with existing workflows gated off the schedule.
- `docs/agents/architecture/infra/ci-setup.md`, `ci-jobs.md`, `releases.md` — the image pins convention.
- `docs/agents/architecture/security.md` — the pinning threat model.
- `docs/agents/folder-structure.md`, `.claude/agents/infra.md` — the `images` file and its owner.
