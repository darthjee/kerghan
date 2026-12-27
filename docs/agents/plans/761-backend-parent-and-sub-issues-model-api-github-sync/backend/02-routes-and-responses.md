# Routes and response fields
Add `parent/set.json`, `parent/remove.json` and `sub-issues.json` under `projects/:projectId/issues/:issueId`, cache class user-scoped, mirroring `issue-dependencies.controller.ts` and its service.

- Set runs in one transaction that first locks the caller's live project rows in ascending id order, then checks in the spec's error order (not found, self, already set, cycle, depth, count). Depth counts the parent's ancestors plus the whole attached subtree.
- Remove answers `404` then `409 ISSUE_PARENT_NOT_SET`.
- Set and remove consume the edit rate limit (weight 1), bump the **child's** marker in the same transaction (set only when the parent is linked too and owners match), and enqueue after commit. Set discards a queued removal of the same pair; remove queues one when the child's marker was bumped.
- Set and remove answer `{ issue }`; the list answers `{ subIssues }`, oldest first, unpaginated.
- Every issue response (show and listing) gains `parent` and `subIssueCount`, loaded in batch in `IssuePresenter`. `syncState` is derived as for dependencies, plus `local` for a cross-owner pair (owner names compared case-insensitively). No internal or GitHub id appears.

Relies on: [sub-issues.md](../../../specs/next-workable-issue/sub-issues.md#api) and #access-credentials-rate-limits-and-logging.

## Files to Change
- `backend/src/issues/issue-sub-issues.controller.ts`, `issue-sub-issues.service.ts` — routes and logic
- `backend/src/issues/issue-sub-issue-presenter.ts`, `issue-sub-issue-http-errors.ts`, `dto/parent-set.dto.ts` — shapes, codes, validation
- `backend/src/issues/issue-presenter.ts`, `issue-response.ts`, `types/issues-api.types.ts`, `issues.module.ts` — new fields and wiring
- `backend/src/issues/tests/` — routes db-spec (error order, access matrix, concurrent sets), response specs, fake services
