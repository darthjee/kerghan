# infra/workflow.md and infra/ci-jobs.md

**`infra/workflow.md`**

- `.codacy.yml` paragraph: "— introduced in PR #33 (issue #30) to resolve a real block: PMD's ecmascript module misparses …" becomes "— it exists because PMD's ecmascript module misparses …". Keep the PMD limitation, the three-file scope and `engines.pmd.exclude_paths`.
- "Other confirmed false positives from that same PR (…)": becomes "Other confirmed false positives (…)". Keep the per-line `eslint-disable-next-line` policy and the guidance for future findings.
- "Why `build-and-release` requires `release-kerghan`": drop "(#341, #362)". Replace "(added by #17 when Render built from `:latest`)" with nothing, or with a current-state phrasing. The fact to keep is that `build-and-release` has no direct dependency on `release-production_kerghan-base(-arm64)` because `release-kerghan` already requires those jobs. "Render no longer builds the full image itself" can become "Render does not build the full image itself".

**`infra/ci-jobs.md`**

- "**One-time dev reset.** #462 moved `kerghan_mysql` from `9.3.0` to `8.4.11`.": becomes "**One-time dev reset.** `kerghan_mysql` runs MySQL `8.4.11`; a dev data directory created by the earlier `9.3.0` image will not start on it." This keeps the actionable instructions, described by version.
- "tagged differently (#339):": drop `(#339)`.
- "Before #339 the dev image was tagged `darthjee/kerghan`. A developer who still has that old local tag …": becomes "Older checkouts tagged the dev image `darthjee/kerghan`. A developer who still has that local tag …". This keeps the cleanup instructions without the number.

## Files to Change
- `docs/agents/architecture/infra/workflow.md` — drop PR #33 / issue #30, #341/#362 and #17; keep the rationale.
- `docs/agents/architecture/infra/ci-jobs.md` — describe the MySQL reset and the old dev tag by version and tag instead of #462/#339.
