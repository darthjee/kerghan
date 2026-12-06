# Plan: Split AuthorizationRequestService into requester and approver services

Issue: [655-split-authorizationrequestservice-into-requester-and-approver-services.md](../../issues/655-split-authorizationrequestservice-into-requester-and-approver-services.md)

## Overview
Move the approver-side methods (`listOpenForUser`, `authorize`, `deny`) of the 300-line `AuthorizationRequestService` into a new `AuthorizationRequestApprovalService`, keep `create`/`poll` where they are, and wire both into the thin controller. No behavior change. The work is backend-only, owned by the `backend` agent.

See [backend.md](backend.md) for the full plan.
