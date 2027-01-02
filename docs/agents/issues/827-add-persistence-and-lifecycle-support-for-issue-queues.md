**Spec hub:** [docs/agents/specs/issue-queues/specs.md](docs/agents/specs/issue-queues/specs.md)

## Context

Issue queues need durable, user-owned queue records and ordered issue memberships integrated with the Issues module's access, lock, and deletion contracts. This is the persistence foundation for queue APIs and queue-based next-issue selection.

## What to do

Implement the queue persistence foundation described in the spec's [data model](docs/agents/specs/issue-queues/data-model.md):

- Add the queues and queue-entry tables, entities/repositories, indexes, unique constraints, and migration. Keep database ids internal and use UUIDs for public queue ids.
- Add queue lookup/ownership support to the Issues access layer and follow existing timestamp/clock and named-query conventions.
- Integrate issue, project, and user deletion cleanup, preserving dense positions and the specified lock order; serialize per-queue membership changes and avoid transient position uniqueness collisions.
- Add fixed limit constants and transaction-ready primitives needed for the 100 queues/user and 5,000 entries/queue caps; API operations enforce them in the dependent API issue.
- Add DB-backed tests for schema constraints, position invariants, cleanup, caps/concurrency primitives, and races/deadlocks listed in the data-model spec.

Do not implement HTTP routes, frontend screens, or queue-based next-issue selection here.

## Acceptance criteria

- The migration is additive, reversible, and creates both tables with every specified unique/index constraint.
- Queue UUIDs are generated at insertion; no response or shared API exposes internal ids.
- Queue membership positions remain dense after add/remove/reorder and deletion cleanup, without unique-key collisions.
- Issue/project/user deletion removes only relevant queue data and does not leave orphan entries; concurrent deletion/write paths honor the documented lock order.
- Limits and concurrent writes are covered by the required DB-backed tests, including simultaneous creates/adds at the caps and shared-queue deletion races.
- Relevant backend lint and coverage tests pass.

## Dependencies

None. This is the persistence foundation; queue HTTP APIs and queue-based next-issue work depend on it.

## Responsible agent

Backend, with data-access review for ownership, transaction and lock-order behavior.

## Spec sections

- `data-model.md`: tables, indexes, positions, limits, lock order, cleanup, required DB tests.
- `security.md`: ownership and internal-id non-disclosure.
