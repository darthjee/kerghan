# Backend: next workable issue and claiming

**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Context

This is the route #746 asks for: given a repository and filters, return the next workable issue,
optionally claiming it, so that a person or an AI agent can work through a queue.

It implements part of the spec for #751. The spec hub in the `**Spec hub:**` pointer is the
technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [next-issue.md](docs/agents/specs/next-workable-issue/next-issue.md), [`epic` filter](docs/agents/specs/next-workable-issue/sub-issues.md#epic-filter), [Product decision](docs/agents/specs/next-workable-issue/specs.md#product-decision)

## What needs to be done

Backend:

- Add `POST /issues/next.json` with its filters, ordering and response, including the `epic`
  filter.
- Add the `issues_claims` table, the release and renewal routes and `claim: { expiresAt }` on issue
  responses.
- Delete the claim on every path that closes an issue (edit, bulk close, sync pull).
- Add the next-route rate limit and its `KERGHAN_ISSUES_NEXT_*` variables, documented in the
  backend environment variables.

Docs:

- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- [ ] Behaves as [next-issue.md](docs/agents/specs/next-workable-issue/next-issue.md) describes.
- [ ] The tests in its "Required tests" section pass, plus the `epic` filter test of
  [sub-issues.md](docs/agents/specs/next-workable-issue/sub-issues.md#required-tests).

## Dependencies

Blocked by the labels sub-issue and the parent and sub-issues sub-issue.
