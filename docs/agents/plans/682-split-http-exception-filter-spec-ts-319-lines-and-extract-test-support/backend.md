# Plan: Split http-exception.filter.spec.ts (319 lines) and extract test support

Issue: [682-split-http-exception-filter-spec-ts-319-lines-and-extract-test-support.md](../../issues/682-split-http-exception-filter-spec-ts-319-lines-and-extract-test-support.md)

## Overview
`backend/src/core/tests/http-exception.filter.spec.ts` (319 lines, 26 `it` / `it.each` blocks) is over the 300-line `max-lines` limit. Extract its shared harness into a module-local support file, split the spec by concern into three files, and delete the original. `http-exception.filter.ts` is not touched.

## Context
- The spec's top (lines 1-47) defines `ISO_TIMESTAMP`, `FakeResponse`, `fakeResponse()`, `hostFor()`, and a `beforeEach` that builds `logger = { error: jest.fn(), debug: jest.fn() }`, `filter = new HttpExceptionFilter(logger as unknown as LoggerService)`, `response = fakeResponse()`, plus a `catchAndGetBody(exception)` closure.
- `core/tests/support/` holds only `fake-clock.ts` and `fake-scheduler.ts`. The other core specs that fake an `ArgumentsHost` (admin/jwt/origin guards, current-user decorator, cache-policy interceptor) fake the request side, so there is nothing to reuse and they stay out of scope.
- Rebase on `main` first: sibling sub-issues of Epic #653 may have added helpers under `core/tests/support/`. Reuse one if it already covers this.
- Naming precedent: `<subject>.<concern>.spec.ts` (e.g. `auth/tests/authorization-request.service.<method>.spec.ts`).

## Implementation Steps

### Step 1 — Extract the harness
Create `backend/src/core/tests/support/http-exception-filter-harness.ts` exporting:
- `ISO_TIMESTAMP` (the same regex),
- the `FakeResponse` interface, `fakeResponse()` and `hostFor(response)`, moved verbatim,
- `buildFilterHarness()`, returning `{ logger, filter, response, catchAndGetBody }`, where `catchAndGetBody(exception)` calls `filter.catch(exception, hostFor(response))` and returns `response.json.mock.calls[0][0]` as `Record<string, unknown>`.

Each new spec builds a fresh harness in its own `beforeEach` (for example `let h: FilterHarness; beforeEach(() => { h = buildFilterHarness(); });`), so state stays isolated per test exactly as today. Keep the file well under 300 lines. Use `.js` import suffixes like the existing specs.

### Step 2 — Split the spec and delete the original
Create three specs in `backend/src/core/tests/`, each with a top-level `describe('HttpExceptionFilter', ...)` (the retry-after one may also name `retryAfterSecondsOf`), moving the blocks verbatim (same `it` titles, the same `it.each` rows, the same assertions):
- `http-exception.filter.body.spec.ts`: "with a plain string HttpException", "with a built-in exception given a string message", "with an object response carrying a specific code", "with an object response without a string message", "with a ValidationPipe-shaped array message", "category codes" (including `HTTP_<status>` for unknown statuses), "with a LockedException", "with an error.meta".
- `http-exception.filter.non-http.spec.ts`: "with a non-HTTP error" (the generic 500 message and the error log of the real error, non-`Error` thrown values) and "with an http-errors-style client error" (statusCode/status precedence, generic message and no error log, the `HTTP <status>` fallback `it.each`).
- `http-exception.filter.retry-after.spec.ts`: the whole "Retry-After" describe, including the `retryAfterSecondsOf` assertions (invalid delays `it.each`, accepts zero).

Delete `http-exception.filter.spec.ts`. Then check that the three files together hold 26 `it` / `it.each` blocks, with no assertion dropped or weakened.

## Files to Change
- `backend/src/core/tests/support/http-exception-filter-harness.ts`: new shared harness.
- `backend/src/core/tests/http-exception.filter.body.spec.ts`: new.
- `backend/src/core/tests/http-exception.filter.non-http.spec.ts`: new.
- `backend/src/core/tests/http-exception.filter.retry-after.spec.ts`: new.
- `backend/src/core/tests/http-exception.filter.spec.ts`: deleted.

## CI Checks
- `backend`: `docker-compose run --rm kerghan_tests yarn lint` (CI job: `backend_checks`)
- `backend`: `docker-compose run --rm kerghan_tests yarn coverage` (CI job: `backend_tests`; coverage must not drop)
- `backend`: `docker-compose run --rm kerghan_db_tests` (CI job: `backend_db_tests`; unaffected, but must stay green)

## Notes
- No new helper is meant for reuse beyond this subject, so `docs/agents/architecture/backend/testing.md` does not need an update. Add one only if the implementation makes the harness generic.
- Never run `yarn`/`jest` on the host. Always go through `docker-compose`.
