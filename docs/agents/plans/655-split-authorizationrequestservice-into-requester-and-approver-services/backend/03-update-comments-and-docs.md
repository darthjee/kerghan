# Update code comments and docs

Point every reference to a moved method at the new service, and mention the new service wherever the service list is given. Leave the migration file alone.

Code comments:
- `backend/src/auth/dummy-digest.ts` — `AuthorizationRequestService#approverPasswordValid` → `AuthorizationRequestApprovalService#approverPasswordValid`.
- `backend/src/auth/dto/authorize-authorization-request.dto.ts` — `AuthorizationRequestService#authorize` → `AuthorizationRequestApprovalService#authorize`.
- `backend/src/auth/authorization-request-result.ts` — the `OpenAuthorizationRequest` comment (`#listOpenForUser()`) → the approval service.
- `backend/src/auth/authorization-request-abuse-guard.service.ts` — "split out of `AuthorizationRequestService`": say it serves both authorization-request services (`create` on the requester side, `authorize` on the approver side).
- `backend/src/core/token-hash.ts` — list stays correct (`AuthorizationRequestService` still hashes poll tokens); no change unless wording needs it.
- `backend/src/auth/tests/support/in-memory-repo.ts` — the guarded-transition comment still refers to the requester side; keep as is.

Docs:
- `docs/agents/backend/routes/auth.md` — the business-logic paragraph names both services (requester: create/poll; approver: mine/authorize/deny), and the source-files table gets a row for `auth/authorization-request-approval.service.ts` while the existing row lists only create and poll.
- `docs/agents/modules/auth/device-authorization.md` — mention the requester/approver split where the flow is introduced. The `#issueSessionFor` reference stays valid. Update the abuse-guard sentence ("Split out of `AuthorizationRequestService` ...") to name both services.
- `docs/agents/modules/auth/user-approval.md` — the status-check list (line 7) stays valid because `AuthorizationRequestService` still does the status re-check in `poll`. Only adjust it if wording now implies otherwise.

## Files to Change
- `backend/src/auth/dummy-digest.ts` — comment.
- `backend/src/auth/dto/authorize-authorization-request.dto.ts` — comment.
- `backend/src/auth/authorization-request-result.ts` — comment.
- `backend/src/auth/authorization-request-abuse-guard.service.ts` — comment.
- `docs/agents/backend/routes/auth.md` — service paragraph + source-files table.
- `docs/agents/modules/auth/device-authorization.md` — name both services.
