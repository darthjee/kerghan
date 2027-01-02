# Access lookup and queue primitives
Add the lookup of the caller's own queue by uuid to `IssuesAccess` (no scattered `user_id` filters). Add limit constants (100 queues per user, 5,000 entries per queue) and transaction-ready primitives (`READ COMMITTED`, queue row `FOR UPDATE`, user row lock for the queue cap, capped create, add, remove, reorder with no transient unique collision, set-based or batched statements, named SQL constants). The dependent API issue maps refusals to HTTP; no controllers here.

Relies on: [data-model.md](../../../specs/issue-queues/data-model.md#positions), [security.md](../../../specs/issue-queues/security.md#ownership)

## Files to Change
- `backend/src/issues/issues-access.ts` — owned-queue lookup
- `backend/src/issues/` — new queue store and limit constants
- DB-backed specs: positions, caps at the boundary, concurrent adds, racing writes, ownership between two users
