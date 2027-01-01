# Issue queues — Security

Ownership, disclosure, cache and logging. Back to the [spec hub](specs.md). The module's
[security rules](../../modules/issues/security.md) apply in full.

## Ownership

- A queue belongs to one user. Every read and write resolves it through the module's single
  access check (`IssuesAccess`), which gains the lookup of the caller's own queue by uuid; no
  scattered `user_id` filters.
- A queue holds only the caller's issues. Adding checks the queue and the issue against the same
  user. Reads of entries, and queue selection, also keep only issues of the caller's live
  projects.
- Admins have no access to anyone's queues.
- Sharing is out of scope. The single access check is what keeps it possible later.

## Non-disclosure

- Another user's queue and a missing one answer the same `404`, on the queue routes and on
  `next.json`.
- Another user's issue, an issue of a deleted project and a missing one answer the same `404`.
- A foreign id in a reorder answers the same `409 QUEUE_REORDER_STALE` as any other mismatch.
- Responses never hold an internal id or `user_id`.

## Requests and cache

- Every queue route: `POST`, `JwtGuard` (no `@Public()`, no `@AdminOnly()`), `OriginGuard`,
  `@CachePolicy(CacheClass.UserScoped)`, `X-Skip-Cache` and `no-store` on success and handler
  errors.
- DTOs use strict types and code-point lengths; values reach SQL only as bound parameters, in
  named SQL constants.
- Both caps are checked under their lock, and the rate limit before the access check.

## Content and logging

- Queue names are untrusted user text, rendered as React text only.
- Queues make no GitHub call and use no integration or credential.
- Never log queue names, issue titles or bodies, label or repository names, or claim ids. Logs
  carry internal ids, operation, outcome kind, error class and counts.
- Services never log `error.message` for a database error; duplicate keys are mapped.

## Review checks

For the `security` and `data-access` agents: the module's
[checklist](../../modules/issues/security.md#review-checklist), applied to every queue route, plus
the ownership and non-disclosure rules above.

## Required tests

- A two-user baseline: one user never lists, reads, changes or claims through another's queue,
  and cannot add another's issue `(db)`.
- The non-disclosure pairs above give identical status, code and message.
- The route access matrix of [api.md](api.md#required-tests).
- The content canary: queue names and issue content with canary strings run through every queue
  route and queue selection, including refusals, and no log line holds them.
- A duplicate name answers `409` and logs nothing holding the value `(db)`.
