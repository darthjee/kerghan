# HTTP-layer tests

E2e with fake services. Extend the route access matrix with the ten queue routes (`401`,
`OriginGuard`, cache headers, `user-scoped`, no `GET`, session scoping, identical
`404 Queue not found`, malformed `:queueId` and body uuids `400`). The matrix helpers currently
only substitute `:projectId` and `:issueId`: add `:queueId`. Entry list and add rows need
`allowProjectId`. Validation specs cover trimming, code-point limits with a 4-byte character,
strict types, pagination bounds, reorder duplicates and the 5,000/5,001 bounds. Body-limit spec:
a 5,000-id body is accepted on reorder, the same size is refused elsewhere, and other routes
still parse bodies. Unit specs cover the services (outcome mapping, rate limit before the writer,
`429` calls nothing) and the response builders.

Relies on: [required tests](../../../specs/issue-queues/api.md#required-tests),
[non-disclosure](../../../specs/issue-queues/security.md#non-disclosure)

## Files to Change

- `backend/src/issues/tests/support/`: new `fake-issue-queues.service.ts`,
  `fake-issue-queue-entries.service.ts`; edit `build-issues-test-app.ts`, `registered-routes.ts`.
- `backend/src/issues/tests/issues-routes.access-matrix.e2e-spec.ts`: queue rows and `:queueId`.
- `backend/src/issues/tests/` (new): `issue-queues.controller.validation.e2e-spec.ts`,
  `issue-queue-body-limit.e2e-spec.ts`, `issue-queues.service.spec.ts`,
  `issue-queue-response.spec.ts`.
