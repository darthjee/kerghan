# Issue: Implementation split: next workable issue

**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Description
#746 adds the next-workable-issue endpoint and what it needs: labels, parent/sub-issues, bulk import and claiming. The endpoint depends on the "blocked by" relationship of #739, which must be implemented first.

This is the implementation split for #746. The spec was written by the earlier sub-issues of the split. The spec hub is the path in this issue's `**Spec hub:**` pointer.

### Readiness

The hub is `Ready` and the spec sub-issues (#747 to #750) are closed, so the split can run. The #739 backend (#744, #755) is merged.

### Scope boundaries

- This issue produces implementation issues and the hub status change only. It implements no code.
- Only `implementation` sub-issues are created. The fold stays in #752.
- Everything in the hub's "Out of scope" list stays out. A gap that needs a new design decision goes back to a spec enhancement issue instead of being decided during the split.

### Dependencies

Blocked by the generation and enhancement sub-issues of this split: the hub must be `Ready`.

## Problem
The spec for #746 is finished, but there are no implementation issues yet, so none of it can be planned or built.

## Expected Behavior
- The hub's `Status` is `Implementing`.
- This issue has been split into implementation sub-issues that carry the same pointer.

### Testing and verification

- The split is complete when the coverage table has no gap: every non-`drop` row of the hub's `## Fold map` belongs to a sub-issue.
- Each sub-issue runs the "Required tests" of its part.

## Solution
- Once the hub is `Ready`, run `/arcanum-split-issue` on this issue. That is the spec-driven split: it breaks the work into implementation issues that implement the spec's sections.
- Set the hub's `Status` to `Implementing`.

### Split guidance

Proposed sub-issues, one per spec part:

| # | Sub-issue | Covers | Blocked by |
| --- | --- | --- | --- |
| 1 | Backend: issue labels (storage, editing API, GitHub sync, release migration) | `labels.md` | none |
| 2 | Backend: parent and sub-issues (relationship, API, GitHub sync) | `sub-issues.md` | 1 |
| 3 | Backend: bulk import of open issues (job, status route, skip records, project refresh) | `import.md` | 1, 2 |
| 4 | Backend: next issue and claiming | `next-issue.md`, hub "Product decision" | 1, 2 |
| 5 | Frontend: labels, parent panel, bulk import and claim badge | `frontend.md` | 1 to 4, #745 |

Rationale and alternatives:

- Each sub-issue carries the "Required tests" of its part.
- Labels go first: import and next issue both read them.
- Sub-issues follow labels, not in parallel, because both extend the reconcile job and the issue response.
- Import needs the parent relationship for its reconcile hints. Next issue needs it for the `epic` filter. 3 and 4 can run in parallel.
- A single backend issue was rejected as too large to review. Splitting each part into local and sync halves was rejected: it adds intermediate states the spec does not define.
- The frontend stays as one issue: the part is small and is a single coverage unit. It waits for #745, whose issue picker "Set parent" reuses.
- Agents: backend for 1 to 4, frontend for 5. Each backend issue also gets the `security` and `data-access` reviews, and the `cache` agent checks the cache headers of new routes.

### Edge cases and shared contracts

- Fields added to issue responses have one owner each: `labels` (1), `parent` and `subIssueCount` (2), `claim: { expiresAt }` (4).
- Deleting a claim when its issue closes (edit, bulk close, sync pull) belongs to 4, although it touches existing close paths.
- The `import` field of the `refresh.json` response and the skip record written on unlink belong to 3.
- The `epic` filter itself is implemented and tested in 4, on the relationship built by 2.
- Lock order (projects, issues, then links and markers) applies to every new table.

### Backward compatibility

- The feature is additive: new tables, routes, response fields and the `issues.import` job. GitHub App permissions do not change.
- The one change to existing data is the release migration of sub-issue 1, which clears `etag` on every link so that labels are pulled.
- Backend sub-issues ship before the frontend, which is safe because nothing existing changes shape.

### Performance and security

No new decision: each sub-issue follows the "Access, credentials, rate limits and logging" section of its part. This includes the extra "get parent" call per reconcile and the new `KERGHAN_ISSUES_NEXT_*` variables (documented in the backend environment variables by 4).

### Hub status

The split commits nothing. After it, this issue's own docs PR sets the hub's `Status` to `Implementing`, together with its row in `docs/agents/specs.md`.
