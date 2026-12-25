# Issue: Write the spec for issue dependencies (blocked by)

**Spec hub:** [docs/agents/specs/issue-dependencies/specs.md](docs/agents/specs/issue-dependencies/specs.md)

## Description

This issue generates the feature spec for #739 — a directed "blocked by" relationship between two
Kerghan issues, mirroring GitHub's native issue-dependencies relationship and synced with GitHub
when both sides are linked. #739's body captures the product decisions behind it (scope, the
chosen data model direction, the GitHub sync approach, the API shape, the frontend approach); this
issue turns them into the technical spec at the pointer above.

**The spec is already written.** It is committed on branch `issue-740` (pushed to GitHub, not yet
merged): the hub and its four parts exist at the pointer, `Status: Ready` (this split has no
enhancement sub-issue), `**Folded by:** #742`, and its row is in `docs/agents/specs.md`'s Active
specs table. The remaining step is opening and merging the PR for that branch.

## Solution

The hub ([specs.md](../specs/issue-dependencies/specs.md)) splits into four parts, each carrying
forward #739's decisions and pinning down what it left open:

- [Data model](../specs/issue-dependencies/model.md) — a new `issues_dependencies` table (directed
  edge, no stored inverse, no cycle detection), matching the module's existing naming/typing
  conventions; cascades on issue/project/user delete; additive `blockedByCount`/`blockingCount`.
- [GitHub sync](../specs/issue-dependencies/sync.md) — reuses the existing per-link reconcile job,
  marker and retry/rate-limit machinery (no new job type); syncs only when both sides are linked;
  failure is tracked per-edge so it never pauses a link's other field sync; the GitHub App
  permission needed for the write calls is a working assumption (`issues: write`, same as
  `updateIssue`) to be confirmed by a new opt-in live-mode contract spec, since GitHub's own public
  docs don't state the permission explicitly.
- [API](../specs/issue-dependencies/api.md) — four new nested routes
  (`blocked-by.json`/`blocked-by/add.json`/`blocked-by/remove.json`/`blocking.json`), the dependency
  object shape, and three new error codes (`ISSUE_SELF_DEPENDENCY`, `ISSUE_DEPENDENCY_ALREADY_EXISTS`,
  `ISSUE_DEPENDENCY_NOT_FOUND`) following the module's existing catalogue style exactly.
- [Frontend](../specs/issue-dependencies/frontend.md) — a "Blocked by" panel on the issue page
  (two lists, an add picker, a plain open-blocker notice), read-only "Blocking", no new list column.

**Scope held constant everywhere:** analysis only, no enforcement. No action anywhere (Close,
Reopen, Delete, sync) is ever gated by a dependency; nothing auto-fixes a stale or failed edge.

## Expected Behavior

Every acceptance criterion from this issue's own body is met:

- The hub exists at the pointer path and every part it lists exists.
- The hub has `Status: Ready` (no enhancement sub-issue in this split), a `## Fold map` and a
  `**Folded by:**` line naming #742.
- `docs/agents/specs.md` has the row for the hub.
- Every pinned-down item (GitHub App permission, error codes, exact schema, the analysis-only
  statement) is carried into the matching part, not left as an assumption.
- Each part ends with its own "Required tests" section.

## Dependencies

None — this is the first sub-issue of the split (already reflected as a real GitHub "blocked by"
link from #741 to this issue).
