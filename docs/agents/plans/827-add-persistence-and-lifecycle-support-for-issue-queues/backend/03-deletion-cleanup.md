# Deletion cleanup
Integrate queue cleanup into single issue deletion, project deletion and `user.deleted`, in the deleting transaction after the markers, locking affected queues in ascending id order and renumbering. Extend the module lock order.

Relies on: [data-model.md](../../../specs/issue-queues/data-model.md#cleanup)

## Files to Change
- `backend/src/issues/` — issue deletion, project deletion and user-deleted cleanup paths
- DB-backed specs: positions after deletion, add racing issue and project deletion, shared-queue deletion deadlock, `user.deleted` scope
