# Split the unit specs and test support

Split `backend/src/auth/tests/authorization-request.service.test-support.ts` so each service has its own context builder and nothing is duplicated:

- Keep the shared pieces in `authorization-request.service.test-support.ts`: `RepoMock`, `queryBuilderMock`, `repoMock`, `sha256`, `buildFakeAuthorizationRequest`, `expectBothCreateCountsComputed` (also imported by `authorization-request-abuse-guard.service.spec.ts`). Keep the requester context there as well: `createAuthorizationRequestServiceTestContext` / `useAuthorizationRequestServiceContext` now build `AuthorizationRequestService` with the trimmed constructor.
- Add `authorization-request-approval.service.test-support.ts` with `AuthorizationRequestApprovalServiceTestContext`, `createAuthorizationRequestApprovalServiceTestContext` and `useAuthorizationRequestApprovalServiceContext`. They reuse `repoMock` from the shared file and build `AuthorizationRequestApprovalService` with a real `AuthorizationRequestAbuseGuardService` over the mocked repository and config, as today. Expose the same getters the approver specs use today (`authorizationRequestRepository`, `userRepository`, `eventEmitter`, `configService`, `service`).

If you prefer, you can move the shared helpers into a separate `authorization-request.test-support.ts` and have both context files import from it. Either layout is fine as long as no helper is defined twice and every file stays well below 300 lines.

Rename the approver specs with `git mv` so history follows them, then point them at the approval context and change their top-level `describe` to `AuthorizationRequestApprovalService`:

- `authorization-request.service.listOpenForUser.spec.ts` → `authorization-request-approval.service.listOpenForUser.spec.ts`
- `authorization-request.service.authorize.spec.ts` → `authorization-request-approval.service.authorize.spec.ts`
- `authorization-request.service.deny.spec.ts` → `authorization-request-approval.service.deny.spec.ts`

`create`/`poll` specs keep their names. Do not remove or weaken any test case. The only changes in each spec should be the import path, the context helper name and the `describe` label. The e2e specs and `authorization-request.controller.e2e-test-support.ts` are not touched.

## Files to Change
- `backend/src/auth/tests/authorization-request.service.test-support.ts` — keep shared helpers and requester context; adapt to the trimmed constructor.
- `backend/src/auth/tests/authorization-request-approval.service.test-support.ts` — new, approver context.
- `backend/src/auth/tests/authorization-request.service.listOpenForUser.spec.ts` → `authorization-request-approval.service.listOpenForUser.spec.ts` — rename + rewire.
- `backend/src/auth/tests/authorization-request.service.authorize.spec.ts` → `authorization-request-approval.service.authorize.spec.ts` — rename + rewire.
- `backend/src/auth/tests/authorization-request.service.deny.spec.ts` → `authorization-request-approval.service.deny.spec.ts` — rename + rewire.
