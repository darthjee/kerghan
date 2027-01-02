# Plan: Add queue-based next issue selection and claims

Issue: [829-add-queue-based-next-issue-selection-and-claims.md](../../issues/829-add-queue-based-next-issue-selection-and-claims.md)

## Overview
`POST /issues/next.json` takes an optional `queue` and then selects the first workable issue in the queue's stored order, optionally claiming it under the locks the repository path also meets on. Requests without `queue` behave as today. The work is backend only: no migration, route, env var or frontend change.

Spec: [Issue queues](docs/agents/specs/issue-queues/specs.md)
Spec revision: `sha256:cb92b1937df06542b7620b23fba59032348feb0e0dc25ced46d6617ca35c41ee`
The spec wins on technical detail; the issue on scope.

See [backend.md](backend.md) for the full plan.

## Product check

All parts are "decided in active spec" (`specs/issue-queues/next-issue.md`, `security.md`, `data-model.md`); repository-only behaviour is "decided" (`backend/routes/issues/next-issue.md`). No open blockers.
