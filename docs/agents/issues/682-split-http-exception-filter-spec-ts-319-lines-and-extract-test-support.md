# Issue: Split http-exception.filter.spec.ts (319 lines) and extract test support

## Description

`backend/src/core/tests/http-exception.filter.spec.ts` has **319 lines**, over the backend ESLint `max-lines` limit of 300 for source files. It covers `HttpExceptionFilter` and `retryAfterSecondsOf` in one top-level `describe` with 26 test blocks (`it` / `it.each`), all sharing one inline harness (`ISO_TIMESTAMP`, `FakeResponse`, `fakeResponse()`, `hostFor()`, and a `beforeEach` that builds a fake logger, the filter and a response, plus a `catchAndGetBody()` helper).

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

The spec is over the 300-line limit, and its one harness is defined inline, so it cannot be split by concern without duplicating that setup in every new file.

## Solution

- **Extract the harness** into `backend/src/core/tests/support/http-exception-filter-harness.ts`: `ISO_TIMESTAMP`, the `FakeResponse` type, `fakeResponse()`, `hostFor()`, and a builder that returns the fake logger, the filter, the response and `catchAndGetBody()`. Each spec calls it from its own `beforeEach`. No existing helper in `core/tests/support/` (`fake-clock.ts`, `fake-scheduler.ts`) or `console-spies.test-support.ts` covers this. The other core specs that fake an `ArgumentsHost` (guards, decorator, interceptor) fake the request, not the response, and are out of scope.
- **Split the spec by concern**, following the `<subject>.<concern>.spec.ts` naming:
  - `http-exception.filter.body.spec.ts`: string/object/ValidationPipe-array responses, category codes, `LockedException`, `error.meta`.
  - `http-exception.filter.non-http.spec.ts`: non-HTTP errors (500 plus error log, non-`Error` values) and http-errors-style client errors (`statusCode`/`status`, reason-phrase fallback).
  - `http-exception.filter.retry-after.spec.ts`: the `Retry-After` header, `error.retryAfterSeconds` and `retryAfterSecondsOf`.
  - The original `http-exception.filter.spec.ts` is removed.

Rules:

- Reuse an existing helper before adding a new one. Sibling sub-issues of #653 may have added some already, so rebase on `main` first.
- Helpers stay module-local in `core/tests/support/`. The new harness file must itself stay at 300 lines or less. Existing root-level `*.test-support.ts` files are not moved.
- Only test code changes. `http-exception.filter.ts` is not modified.

## Acceptance criteria

- No resulting spec or helper file is over 300 lines, and `http-exception.filter.spec.ts` is gone.
- The same 26 test blocks (`it` / `it.each`, with the same `it.each` rows) exist across the new files. The only exception is a duplicated case merged into a shared behavior, which the PR must call out.
- Every assertion is kept. In particular, these are neither dropped nor weakened: the generic 500 message that never leaks the real error, the error log for non-HTTP errors and its absence for 4xx client errors, the `Retry-After` and `retryAfterSeconds` rules (rounding up, rejecting invalid delays, accepting zero), and `meta` never being copied on the ValidationPipe array path.
- Backend coverage does not drop.
- The new harness is documented in `docs/agents/architecture/backend/testing.md` only if it is meant for other specs to reuse.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host).
