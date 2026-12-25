# GitHub sync integration

Add the three new Integrations-module GitHub operations and extend the existing per-link reconcile
job to push/pull dependency edges. No new job type, no new marker table, no new trigger — reuses
`IssuesReconcileJob`/`IssuesSyncService.reconcile()` and the existing `issues_pending_writes`
marker exactly as field edits do today.

Relies on: [sync.md](../../../specs/issue-dependencies/sync.md)

- `backend/src/integrations/github/integrations-github.service.ts` (`IntegrationsGithubService`,
  read-only): add `getBlockedBy(userId, integrationId, repo, number)` →
  `GET /repos/{owner}/{repo}/issues/{number}/dependencies/blocked_by`, mirroring how `getIssue` is
  built.
- `backend/src/integrations/github/integrations-github-issue-writer.service.ts`
  (`IntegrationsGithubIssueWriter`): add `addBlockedBy(userId, integrationId, repo, number,
  blockingGithubIssueId)` (`POST .../dependencies/blocked_by` body `{ issue_id }`) and
  `removeBlockedBy(...)` (`DELETE .../dependencies/blocked_by/{issue_id}`), both following
  `updateIssue`'s shape: `this.runner.run(userId, integrationId, '<op_name>',
  ISSUE_WRITE_PERMISSIONS, (token) => this.issueClient.<method>(...))`. `repo`/`number` are always
  the **blocked** issue's.
- `backend/src/integrations/github-issue-client.service.ts`: add the three `fetch`-level request
  builders (`getBlockedBy`/`addBlockedBy`/`removeBlockedBy`), parallel to how `getIssue`/
  `updateIssue` build theirs.
- `backend/src/issues/issues-sync.service.ts` (`IssuesSyncService.reconcile()`): extend the
  existing per-link diff, alongside the title/body/state diff, with:
  - **Push** (this issue as `blocked_issue_id`): on dependency create while both sides linked,
    insert the row and bump the blocked issue's existing pending-write marker in the same
    transaction; while one side is unlinked, insert with no marker bump, and bump it once the
    missing side's link transitions to `linked` (scan that issue's unsynced dependencies,
    `synced_at IS NULL`, `sync_failed_reason IS NULL`, whose counterpart is now also linked). On
    removal, delete the row and bump the marker in the same transaction regardless of whether
    `synced_at` was ever set. At push time, re-check both sides still linked; skip (no failure,
    re-enqueues) if not. Outcomes: `201`/`200` → set `synced_at` (create) or hard-delete the row
    (remove; `404` on `DELETE` counts as success). `403`/`422` after exhausting
    `KERGHAN_ISSUES_SYNC_MAX_RETRIES`/`KERGHAN_ISSUES_SYNC_COOLDOWN_MS` (no new env var) →
    `sync_failed_reason` = `forbidden`/`validation_failed`; `retries_exhausted` on an exhausted
    transient failure (`5xx`, timeout, network error). `sync_failed_reason` never touches the
    link's own `status`/`status_reason`, and that issue's other field sync and other dependencies
    keep running independently.
  - **Pull** (this issue as `blocked_issue_id`): call `getBlockedBy`, then reconcile against local
    rows — a GitHub-side blocker that maps (by `github_issue_id`) to another of this user's linked
    Kerghan issues: create the local row with `synced_at` set immediately; one with no matching
    Kerghan issue at all: ignore silently (not representable). A local row with `synced_at` set
    that GitHub no longer lists: delete it locally (GitHub's state wins, no confirmation). A local
    row still pending push is left alone by the pull (same reconcile call, not a race). Never call
    `GET .../dependencies/blocking` — the reverse direction is always the local query
    (`WHERE blocking_issue_id = X`).
- Test doubles: extend `FakeIntegrationsGithubService` (and its writer view) in
  `backend/src/integrations/tests/support/fake-integrations-github.service.ts` with the three new
  operations, and add matching case builders to
  `backend/src/integrations/tests/support/github-issue-builders.ts`.
- Contract spec: add `backend/src/integrations/tests/integrations-github.contract.dependencies.spec.ts`,
  alongside `integrations-github.contract.issues.spec.ts`, covering `getBlockedBy`/`addBlockedBy`/
  `removeBlockedBy` against the real `fetch` level, mirroring
  `github-issue-redirect.contract.spec.ts`'s two-mode structure (recorded mode always in CI; live
  mode opt-in via `KERGHAN_GITHUB_CONTRACT_LIVE=1` + `KERGHAN_GITHUB_CONTRACT_TOKEN`/`_REPO`, plus
  a new feature-specific live-mode issue-number env var, e.g.
  `KERGHAN_GITHUB_CONTRACT_BLOCKING_ISSUE`) — this is what confirms empirically whether the
  existing `issues: write` GitHub App permission actually covers these endpoints (undocumented by
  GitHub's own REST reference). If it doesn't, add the required permission to
  `github-installation-permissions.ts`'s existing sets and update
  `docs/agents/specs/issue-dependencies/sync.md` in the same PR.

## Files to Change

- `backend/src/integrations/github/integrations-github.service.ts` — add `getBlockedBy`.
- `backend/src/integrations/github/integrations-github-issue-writer.service.ts` — add
  `addBlockedBy`/`removeBlockedBy`.
- `backend/src/integrations/github-issue-client.service.ts` — add the three request builders.
- `backend/src/issues/issues-sync.service.ts` — extend `reconcile()` with the push/pull dependency
  diff (and whichever sibling files it already delegates to, e.g. `issue-sync-merge.ts`,
  `issue-sync-commit.ts`, `issue-sync-reader.ts`, `issue-sync-github.ts` — read them closely before
  extending, they were not fully read during planning).
- `backend/src/integrations/tests/support/fake-integrations-github.service.ts` — extend the fake.
- `backend/src/integrations/tests/support/github-issue-builders.ts` — add builders.
- `backend/src/integrations/tests/integrations-github.contract.dependencies.spec.ts` — new
  contract spec.
- `backend/src/integrations/github-installation-permissions.ts` — only if the live-mode contract
  spec shows `issues: write` insufficient.
