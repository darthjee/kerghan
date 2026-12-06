# Extract AuthorizationRequestApprovalService

Create `backend/src/auth/authorization-request-approval.service.ts` with an `@Injectable()` `AuthorizationRequestApprovalService`, and move into it, verbatim:

- the public methods `listOpenForUser`, `authorize`, `deny` (with their JSDoc);
- the private helpers `#loadOwnedOpenRequest`, `#approverPasswordValid`;
- the constants `AUTHORIZE_FAILURE_MESSAGE`, `DENY_FAILURE_MESSAGE` (with their comment).

Its constructor injects only what the approver side uses: `@InjectRepository(AuthorizationRequest)` repository, `@InjectRepository(User)` repository, `EventEmitter2`, and `AuthorizationRequestAbuseGuardService`. Imports needed: `BadRequestException`, `MoreThan`, `compareOrDummy`, `OpenAuthorizationRequest`, and the `Approved`/`Denied` events. Write a class JSDoc that describes the approver side and says it is not exported from `AuthModule`. Follow the existing constructor/JSDoc style.

Trim `authorization-request.service.ts` to the requester side (`create`, `poll`, `#expire`, `#claim`, `#issueSessionFor`, `#ttlMs`). Drop the constructor dependencies and imports it no longer uses. `abuseGuard` is still needed for `isOverCreateLimit`/`enforceOpenCapFor`, and `userRepository`, `TokenService` and `ConfigService` are still needed. Update the class JSDoc so it says it covers only the requesting device, and point to the approval service for the approver side.

Inject both services into `authorization-request.controller.ts` (new field `authorizationRequestApprovalService`). Route `mine`/`authorize`/`deny` through it, and update the constructor JSDoc and the class comment ("delegating all business logic to ..."). The controller stays thin: only the delegation target changes.

Register `AuthorizationRequestApprovalService` in the `providers` of `auth.module.ts`, next to `AuthorizationRequestService`. Do not add it to `exports`.

## Files to Change
- `backend/src/auth/authorization-request-approval.service.ts` — new, approver-side service.
- `backend/src/auth/authorization-request.service.ts` — requester side only; unused deps/imports removed; JSDoc updated.
- `backend/src/auth/authorization-request.controller.ts` — inject both services; approver routes delegate to the new one; comments updated.
- `backend/src/auth/auth.module.ts` — register the new provider.
