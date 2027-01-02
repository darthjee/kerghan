# DTOs, services, controllers and errors

Add the ten routes. Each controller is `@Controller()` with
`@CachePolicy(CacheClass.UserScoped)`, `POST` only, ids through `uuidParamPipe()`, `200` except
create and add (`201`), `200 {}` for delete and remove. The services map writer outcomes to HTTP
errors.

- Write order: DTO (`400`), `IssueEditRateLimiter.consume(userId, 1)` (`429` with
  `issueEditRateLimited`), then the writer (queue `404`, issue `404`, then the `409`s). All six
  writes consume 1 whatever the size; reads consume nothing.
- Name: trimmed string of 1 to 100 code points (`trimString`, `MinCodePoints`, `MaxCodePoints`).
- Listings: `page` and `perPage` as `ListProjectsDto`; optional `issueId` uuid, explicit `null`
  rejected.
- Reorder: `issueIds` array of 0 to 5,000 uuids, case-insensitive duplicates rejected, lowercased
  by the mapper and echoed. Move `NoCaseInsensitiveDuplicates` out of the bulk-state DTO so both
  use it.
- New codes: `QUEUES_LIMIT_REACHED`, `QUEUE_ENTRIES_LIMIT_REACHED`, `QUEUE_NAME_TAKEN`,
  `QUEUE_ENTRY_ALREADY_EXISTS`, `QUEUE_ENTRY_NOT_FOUND`, `QUEUE_REORDER_STALE`, with the
  messages of the spec and no `error.meta`.
- Rename answers the queue with its current `entryCount`; create answers `0`.
- No queue names or issue content in logs.

Relies on: [routes](../../../specs/issue-queues/api.md#routes),
[writes](../../../specs/issue-queues/api.md#writes),
[errors](../../../specs/issue-queues/api.md#errors),
[rate limit](../../../specs/issue-queues/api.md#rate-limit),
[order of checks](../../../specs/issue-queues/api.md#order-of-checks),
[requests and cache](../../../specs/issue-queues/security.md#requests-and-cache)

## Files to Change

- `backend/src/issues/dto/`: new `queue-name.dto.ts` (create and rename), `list-queues.dto.ts`,
  `list-queue-entries.dto.ts`, `queue-entry.dto.ts` (add and remove), `reorder-queue.dto.ts`,
  `no-case-insensitive-duplicates.ts`; edit `bulk-issue-state.dto.ts`.
- `backend/src/issues/types/queues-api.types.ts` (new): service inputs.
- `backend/src/issues/issue-queues.service.ts`, `issue-queue-entries.service.ts` (new).
- `backend/src/issues/issue-queues.controller.ts`, `issue-queue-entries.controller.ts` (new).
- `backend/src/issues/issue-queue-http-errors.ts`: the `409` helpers.
- `backend/src/core/error-codes.ts`: the new codes.
- `backend/src/issues/issues.module.ts`: providers, controllers, module doc comment.
