# Plan: Add persistence and lifecycle support for issue queues

Issue: [827-add-persistence-and-lifecycle-support-for-issue-queues.md](../../issues/827-add-persistence-and-lifecycle-support-for-issue-queues.md)

## Overview
Backend-only persistence foundation for issue queues: two tables, entities, access lookup, deletion cleanup and transaction-ready primitives. No HTTP routes, screens or next-issue selection.

Spec: [Issue queues](docs/agents/specs/issue-queues/specs.md)
Spec revision: `sha256:cb92b1937df06542b7620b23fba59032348feb0e0dc25ced46d6617ca35c41ee`
The spec wins on technical detail; the issue on scope.

See [backend.md](backend.md) for the full plan.
