# Issue: Backend: issue dependencies (model, API, sync)

**Spec hub:** [docs/agents/specs/issue-dependencies/specs.md](docs/agents/specs/issue-dependencies/specs.md)

## Description

Kerghan issues will be able to declare that they are blocked by another Kerghan issue, mirroring GitHub's own issue-dependencies relationship, and that relationship will stay synced with GitHub for issues linked on both sides.

This issue implements the backend half of the spec for #741: the data model, the API, and the GitHub sync integration. The frontend half (the issue-page panel) is #745, which is blocked by this issue.

**Implements:** [model.md](docs/agents/specs/issue-dependencies/model.md), [api.md](docs/agents/specs/issue-dependencies/api.md), [sync.md](docs/agents/specs/issue-dependencies/sync.md). The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

## Problem

Today Kerghan has no way to express that one issue is blocked by another: no table to store the relationship, no routes to query or change it, and no sync with GitHub's own issue-dependencies API for issues linked on both sides. Without it, a user has to leave Kerghan and check GitHub directly to know whether an issue is blocked.

## Expected Behavior

- Unique index rejects a duplicate (blocked_issue_id, blocking_issue_id) pair; self-reference is refused before any row is written; all three cascade paths (issue delete, project delete, user.deleted) remove dependency rows in the same transaction.
- blockedByCount/blockingCount match the row counts exactly, including right after an add/remove on the same request cycle.
- The four routes join the existing route access matrix (401/OriginGuard/X-Skip-Cache/user-scoped, foreign/deleted -> 404, malformed uuid -> 400) and every new error code fires in the documented check order.
- No response contains an internal id, a GitHub id, user_id or credential material.
- A dependency is pushed only once both sides are linked, backfilled once the second side links, and skipped (no failure) if either side drops link mid-push.
- sync_failed_reason on a dependency never flips its link's own status, and that issue's field sync keeps running.
- Pull creates a local row for a GitHub blocker that maps to a linked Kerghan issue, ignores one that doesn't, and removes a local synced_at row GitHub no longer lists.
- No call to GET .../dependencies/blocking anywhere in the implementation.
- FakeIntegrationsGithubService (and its writer view) and the builders in tests/support/github-issue-builders.ts are extended with the three new operations.
- A new fidelity contract spec, alongside integrations-github.contract.issues.spec.ts, covers getBlockedBy/addBlockedBy/removeBlockedBy against the real fetch level, with the same opt-in live mode as github-issue-redirect.contract.spec.ts, to confirm the GitHub App permission.

## Solution

- Add the issues_dependencies table (directed edge blocked_issue_id/blocking_issue_id, created_at, synced_at, sync_failed_reason), its unique index, ownership check, self-reference refusal, and the cascades on issue/project delete and user.deleted (model.md).
- Add the additive blockedByCount/blockingCount on every existing issue response.
- Add the four routes - blocked-by.json, blocked-by/add.json, blocked-by/remove.json, blocking.json - their dependency object shape (including derived syncState), and the new error codes (ISSUE_SELF_DEPENDENCY, ISSUE_DEPENDENCY_ALREADY_EXISTS, ISSUE_DEPENDENCY_NOT_FOUND) in issue-dependency-http-errors.ts (api.md).
- Add getBlockedBy/addBlockedBy/removeBlockedBy to the Integrations module's GitHub service/writer, under the owner's credential, and the per-link push/pull reconcile logic reusing the existing pending-write marker and retry/rate-limit handling (sync.md).
- Carry the Implements links above to the hub sections this issue implements.

## Benefits

- Issue dependencies become visible and queryable within Kerghan, with no need to check GitHub directly.
- Dependency state stays consistent with GitHub for issues linked on both sides, with no new enforcement: closing, reopening and deleting stay exactly as unaffected as they are today.
- Unblocks #745 (the frontend panel), which can build directly on these routes.
