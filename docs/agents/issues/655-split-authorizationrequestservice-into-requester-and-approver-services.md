# Issue: Split AuthorizationRequestService into requester and approver services

## Description

`backend/src/auth/authorization-request.service.ts` has 300 lines, right at the backend ESLint `max-lines` limit (`warn`, 300). Its five public methods serve two different actors:

- **Requester side** (the device asking to sign in): `create`, `poll`, with the private helpers `#expire`, `#claim`, `#issueSessionFor`.
- **Approver side** (the signed-in user approving it): `listOpenForUser`, `authorize`, `deny`, with the private helpers `#loadOwnedOpenRequest`, `#approverPasswordValid` and the `AUTHORIZE_FAILURE_MESSAGE` / `DENY_FAILURE_MESSAGE` constants.

The private helpers already fall cleanly on one side each, so the split needs no new shared collaborator beyond the existing `authorization-request-transition.ts` / `authorization-request-result.ts`.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Solution

- Keep `AuthorizationRequestService` for the requester side (`create`, `poll`) and move the approver side (`listOpenForUser`, `authorize`, `deny`) to a new `AuthorizationRequestApprovalService` in `backend/src/auth/authorization-request-approval.service.ts`. Each service injects only the dependencies it uses; the requester keeps the TTL default and `TokenService`, the approver keeps `compareOrDummy` and the failure-message constants.
- Share common logic through the existing `authorization-request-transition.ts` / `authorization-request-result.ts`; do not duplicate code between the two services.
- `authorization-request.controller.ts` injects both services and stays thin. No business logic moves into the controller.
- Register the new provider in `auth.module.ts`. Neither service is exported from `AuthModule`.
- Move the approver specs to the new service name: `authorization-request.service.{listOpenForUser,authorize,deny}.spec.ts` become `authorization-request-approval.service.<method>.spec.ts`. Split `authorization-request.service.test-support.ts` so each service has the support it needs, with shared pieces kept in one place.
- Update doc comments that point at the moved methods (`dummy-digest.ts`, `core/token-hash.ts`, `dto/authorize-authorization-request.dto.ts`, `authorization-request-abuse-guard.service.ts`). Leave the existing migration file unchanged.
- Update the docs that name the service: `docs/agents/modules/auth/device-authorization.md`, `docs/agents/modules/auth/user-approval.md`, `docs/agents/backend/routes/auth.md`.

## Acceptance criteria

- Each resulting service file is well below 300 lines (aim for 200 or less).
- No behavior change: the endpoints, response bodies, status codes, lockout and abuse-guard behavior, timing-safe comparisons and logging all stay the same.
- No test is removed, and the e2e specs for `authorization-request.controller.*` pass unchanged.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host). Backend coverage does not drop.
- The `security` and `data-access` reviewers look at the change, since it touches the auth flow.
