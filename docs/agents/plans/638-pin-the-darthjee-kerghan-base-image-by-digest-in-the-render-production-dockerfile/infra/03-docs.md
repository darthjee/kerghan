# Update the docs

Describe the image-backed Render service and remove every mention of the thin Dockerfile.

- "Render deploy" in `releases.md`: image-backed service, the new `deploy.sh` flow, `force_deploy <tag> <digest>` (digest from the `release-kerghan` log), the one-time dashboard switch, dashboard rollback reusing the exact digest, and re-runs (re-running `release-kerghan` yields a new digest, so re-run `build-and-release` after it). Replace "No Render dashboard change is needed". In the `release-kerghan` section, add `build-and-release` as a consumer of the digest file.
- Check `docs/agents/specs.md` and `README.md` for descriptions of the Render deploy and update any found.
- Finish with a repository search for `production_kerghan/`, `thin Dockerfile`, `check_dockerfile_version` and `RENDER_DOCKERFILE` (`production_kerghan-base` stays).

## Files to Change
- `docs/agents/architecture/infra/releases.md` — "Render deploy" and `release-kerghan`.
- `docs/agents/architecture/infra/ci-jobs.md` — `build-and-release` row and the leaf-image paragraph.
- `docs/agents/architecture/infra/ci-setup.md` — script table and the `ENTRYPOINT` note.
- `docs/agents/architecture/infra/workflow.md` — "Why `build-and-release` requires `release-kerghan`".
- `docs/agents/architecture/infra.md` — hub summary, if it describes the Git-backed build.
- `docs/agents/folder-structure.md` — `dockerfiles/` description.
- `.claude/agents/infra.md` — `darthjee/kerghan` is built from `dockerfiles/release_kerghan/`.
