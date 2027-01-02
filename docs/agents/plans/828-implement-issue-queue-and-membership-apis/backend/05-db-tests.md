# DB-backed tests

Full-route specs on real MySQL. The write, limit, position, cleanup and race specs of #827 already
exist; add only what the routes introduce: create/list/show/rename/delete; duplicate names by case
and accents (`409`, nothing logged holding the value); listing defaults, order, totals, pages past
the end and `contains`; bounded query counts for both listings; add/remove/reorder with their
`409`s leaving rows unchanged; a 5,000-id reorder; the two-user baseline and identical
non-disclosure answers; each write counting in the edit window, `429` before the access check,
and refusals writing nothing; no internal id or `user_id` in any response. Extend the content
canary to every queue route, refusals included. Check the existing race specs against the issue's
concurrency criteria and add a case only for a gap.

Relies on: [API required tests](../../../specs/issue-queues/api.md#required-tests),
[security required tests](../../../specs/issue-queues/security.md#required-tests),
[data-model required tests](../../../specs/issue-queues/data-model.md#required-tests)

## Files to Change

- `backend/src/issues/tests/issue-queues.routes.db-spec.ts` (new).
- `backend/src/issues/tests/issue-queue-entries.routes.db-spec.ts` (new).
- `backend/src/issues/tests/issues-content-canary.db-spec.ts` and its support files: queue routes.
- `backend/src/issues/tests/support/issues-http-db-harness.ts`: register the queue controllers
  and the body limit, if it does not pick them up from the module.
