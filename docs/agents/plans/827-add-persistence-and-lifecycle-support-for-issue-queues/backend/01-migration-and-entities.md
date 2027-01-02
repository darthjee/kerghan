# Migration and entities
Additive, reversible migration creating `issues_queues` and `issues_queue_entries` with every column, unique constraint and index of the spec; entities registered in the module and data source. `uuid` from `randomUUID()` at insert; `datetime` columns from the injected `Clock`; logical foreign keys only.

Relies on: [data-model.md](../../../specs/issue-queues/data-model.md)

## Files to Change
- `backend/src/database/migrations/<timestamp>-issues-create-queues.ts` — both tables; `down` drops entries then queues
- `backend/src/issues/entities/` — the two entities and index export
- `backend/src/issues/issues.module.ts` and any entity registration
- DB-backed specs for schema constraints and `down`
