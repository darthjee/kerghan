# Query, service and route

- `dto/search-issues.dto.ts`: `page`, `perPage`, `search`, with the decorators and defaults of `ListIssuesDto`
  (no `state`).
- `IssueStore` (or a new `issue-search-store.ts` if it grows too large): one query joining `issues` to
  `issues_projects` on `user_id = :userId AND deleted_token = 0`; search with `escapeLike` as in `page`; order
  `created_at DESC, id DESC`; paginate and count; never select `body`.
- `issue-search.service.ts`: maps rows to the response (public uuids only).
- `issue-search.controller.ts`: `@Post('issues/search.json')`, `@HttpCode(200)`,
  `@CachePolicy(CacheClass.UserScoped)`, `@CurrentUser()`. No rate limit.
- Register both in `issues.module.ts`; add the types to `types/issues-api.types.ts`.

Relies on: [api.md](../../../specs/issue-dependencies/api.md#routes).

## Files to Change
- `backend/src/issues/` — the files above.
