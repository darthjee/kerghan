**Spec hub:** [docs/agents/specs/issue-queues/specs.md](docs/agents/specs/issue-queues/specs.md)

## Context

The existing `POST /issues/next.json` selects a workable issue by repository. Extend it to select from a caller-owned queue while preserving the current repository-only behavior and issue-level claim guarantees.

## What to do

Implement the spec's [next-issue by queue](docs/agents/specs/issue-queues/next-issue.md) behavior and tests:

- Accept an optional queue UUID. Keep repository required when queue is absent; allow it to be omitted with a queue and use it as a narrowing filter when supplied.
- Reject non-empty `priorityLabels` with a queue; retain existing semantics for labels, excluded labels, epic, claims, rate limits, and repository-only requests.
- Select queue candidates in stored position order, intersecting filters without reordering. Skip closed, blocked, and claimed issues while retaining their memberships; preserve counts and empty-success response behavior.
- Preserve queue and repository non-disclosure; a valid repository with no matching queue entries returns an empty success.
- For claims, lock live projects in ascending id order, then lock and recheck the selected issue before writing the existing claim. Coordinate with the existing repository path so claims cannot duplicate across queues or repository selection. Do not lock a queue for selection.
- Add unit, DB-backed and e2e tests for validation, filtering/order/counts, ownership, two queues sharing an issue, queue-vs-repository claim races, deletion races, and unchanged repository-only behavior.

Do not implement queue CRUD or frontend screens here.

## Acceptance criteria

- Queue requests match the complete next-issue spec, including filters, error behavior, ordering, performance bound and claim locking.
- Calls without `queue` preserve today's validation, filtering, ordering, lock behavior and response.
- Concurrent claims through any mix of queue/repository paths never return the same issue, and issue/project deletion races leave no orphan claim or deadlock.
- Required existing and new backend tests, lint, and coverage pass.

## Dependencies

- Depends on #827 for queue persistence, access integration and transaction/locking primitives.
- Depends on #828 for the shared queue lookup/ownership contract and queue API foundation.

## Responsible agent

Backend, with data-access and security review.

## Spec sections

- `next-issue.md`: request validation, candidate/filter semantics, ordering, counts, claims, rate limits, tests.
- `security.md`: non-disclosure and ownership rules.
- `data-model.md`: lock order and deletion-race contracts.
