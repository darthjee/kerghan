# Infra Plan: Pin the outer kerghan-standalone image by digest in the client

Main plan: [plan.md](plan.md)

## Shared contracts

- **Consumes** the client stamp lines `KERGHAN_IMAGE_DIGEST=""` / `KERGHAN_IMAGE_DIGEST_OFFLINE=""` in `standalone/bin/kerghan`. Each appears once, right after `KERGHAN_VERSION`, empty in the repository. A stamped value is `sha256:<64 lowercase hex>`, the multi-arch index digest.
- **Produces and consumes** `release/standalone-digests` (repository-relative, carried through the CircleCI workspace):
  ```
  online=sha256:<64 hex>
  offline=sha256:<64 hex>
  ```

## Steps

- [01 — Capture the pushed index digests](infra/01-capture-digests.md)
- [02 — Stamp the staged client](infra/02-stamp-staged-client.md)
- [03 — Hand the digests over in CircleCI](infra/03-circleci-workspace.md)
- [04 — Release docs](infra/04-docs.md)

## CI Checks

- `scripts/test`: `docker-compose run --rm scripts_tests` (CI job: `scripts_tests`). Never run bats on the host.

## Notes

- The digests file must never be committed: add `release/` to `.gitignore` if the folder is not already ignored.
- Re-running only `release-kerghan-assets` reuses the workspace of the same workflow, so it re-stamps the same digests. Re-running `release-kerghan-standalone` re-pushes, writes new digests, and the assets job must be re-run after it (the `requires` chain does this in a workflow re-run).
- `promote` keeps re-pointing `latest`/`latest-offline` by tag. That is unchanged.
