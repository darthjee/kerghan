# Request validation

Accept `queue` on `next.json`.

- `queue`: `@ValidateIf(given)` + `@IsUUID()`, so `null` and malformed values are `400`.
- `repository`: validated when `queue` is `undefined` or `repository` is sent. So it is required without a queue, and `null` is rejected in both cases.
- `priorityLabels`: a small custom validator refuses a non-empty array when `queue` is sent. An empty array passes. The existing label-set rules stay.
- `NextIssueInput`: `repository?: string`, `queue?: string`. Keeping `queue` optional lets the existing specs' inputs stay unchanged, so the service must treat `undefined` as "no queue".
- Tests: a new unit spec for the DTO (all rules above, plus today's rules without `queue`) and an e2e spec over `build-issues-test-app.ts` with `FakeIssueNextService` (`400 VALIDATION_FAILED` with no service call; a valid queue body reaches the service).

Relies on:
- [Request](../../../specs/issue-queues/next-issue.md#request)

## Files to Change
- `backend/src/issues/dto/next-issue.dto.ts`
- `backend/src/issues/types/issues-api.types.ts`
- `backend/src/issues/issue-next.controller.ts` (JSDoc only)
- `backend/src/issues/tests/next-issue.dto.spec.ts` (new)
- `backend/src/issues/tests/issue-next.controller.validation.e2e-spec.ts` (new)
