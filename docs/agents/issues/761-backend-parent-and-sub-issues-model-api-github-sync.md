# Issue: Backend: parent and sub-issues (model, API, GitHub sync)

**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Context

Kerghan issues have no parent/sub-issue relationship, so the next-workable-issue route cannot restrict its answer to one epic. This adds the relationship, mirroring GitHub's native sub-issues.

This issue implements part of the spec for #751. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [sub-issues.md](docs/agents/specs/next-workable-issue/sub-issues.md)

## What to do

- Add the `issues_sub_issues` table with its ownership, cycle and limit rules.
- Add the `parent/set.json`, `parent/remove.json` and `sub-issues.json` routes, and `parent` and `subIssueCount` on issue responses.
- Sync through the existing reconcile, with the `getParentIssue`, `addSubIssue` and `removeSubIssue` operations.
- The `epic` filter itself belongs to the next-issue sub-issue; this one provides the relationship it reads.

- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- Behaves as [sub-issues.md](docs/agents/specs/next-workable-issue/sub-issues.md) describes.
- The tests in its "Required tests" section pass, except the `epic` filter one, which the next-issue sub-issue carries.

## Dependencies

The labels sub-issue (#760) extended the same reconcile job and issue response. It is merged, so nothing blocks this issue.

## Implementation decisions

These fill gaps the hub leaves open. They follow how issue dependencies (#739) behave in the code.

### Scope boundaries

- In scope: backend only (migration, entity, store, routes, response fields, sync, GitHub operations, fakes and contract specs, the route and endpoint docs the change needs).
- Out of scope: the `epic` filter, bulk import (including reconciles it enqueues for imported parents), any frontend work, and folding the spec into the module docs.
- The response of `parent/set.json` and `parent/remove.json` is `{ issue }`, the child's refreshed issue object. `sub-issues.json` answers `{ subIssues }`, each `{ id, title, state, projectId, syncState, syncFailedReason }`, oldest relationship first, not paginated.
- A failed relationship is retried as a failed dependency is: remove it and set it again. "Retry sync" does not reset it.

### Lifecycle of a relationship

- Unlinking either side resets `synced_at` and `sync_failed_reason` on every row where the issue is parent or child, and discards queued removals that involve it. A relink pushes again.
- When the second side gets linked, the child's marker is bumped for each unsynced, unfailed row waiting on it (cross-owner pairs excluded).
- Deleting an issue or purging a project deletes rows where an affected issue is either side, and queues nothing for GitHub.
- Lock order: projects, issues, dependencies, sub-issues, links, markers.
- A project's repository cannot change while it has links, so no extra handling is needed there.

### Push and pull edge cases

- **Re-parenting:** while a removal is still owed for a child (a transient failure, not the last attempt), its pending create waits. Sending it first would make GitHub refuse it and mark it `validation_failed` for no reason.
- **Removal still queued:** the pull never recreates a pair whose removal is queued.
- **Syncable** means: both sides linked, neither link `gone`, neither repository dangling or Unavailable, and same repository owner. A pair that is not syncable is neither pushed nor removed by a pull; it stays pending, with no failure.
- **Local parent wins while unsynced:** if the child has a local row that is pending, failed or local-only (including cross-owner), a different GitHub parent is ignored. Only a synced row is replaced.
- **Refused add:** a `422` is confirmed with `getParentIssue`; if GitHub already reports that parent, the row is synced.
- **Which integration:** the writes use the integration that served the child's field sync, even when the parent is in another repository of the same owner. A refusal sets `forbidden` or `validation_failed` on the relationship only.
- **Order in the job:** fields and labels, then dependencies, then parent. A rate limit in one step stops the following ones. The marker is kept while any of them still owes a push.

### Backward compatibility

- Purely additive: one new table, three routes, two response fields.
- There is no backfill. GitHub parents of already linked issues appear after the child's next reconcile, and linking an issue enqueues none.
- Each reconcile costs one more GitHub request.

### Performance and security

- `parent` and `subIssueCount` are loaded in batch for issue lists (no query per issue).
- The new routes are user-scoped and declare their cache policy accordingly.

### Testing strategy

- The spec's "Required tests" (except the `epic` one), plus: unlink reset and relink, re-parenting with a failing removal, a gone or Unavailable parent side, and an unsynced local parent surviving a pull.
