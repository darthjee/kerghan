# Frontend: labels, parent panel, bulk import and claims

**Spec hub:** [docs/agents/specs/next-workable-issue/specs.md](docs/agents/specs/next-workable-issue/specs.md)

## Context

The backend additions for #746 need their UI: labels, the parent panel, the bulk import button and claims. There is no screen for `next.json`.

This issue implements part of the spec for #751. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [frontend.md](docs/agents/specs/next-workable-issue/frontend.md)

## What needs to be done

- Show and edit labels, including the `validation_failed` panel message.
- Add the parent and sub-issues panel, with the issue search picker.
- Add "Import open issues" with its running state, status polling and results.
- Show claims and offer Release.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- [ ] Behaves as [frontend.md](docs/agents/specs/next-workable-issue/frontend.md) describes.
- [ ] The tests in its "Required tests" section pass.

## Dependencies

Blocked by the four backend sub-issues of this split, and by #745, whose issue picker "Set parent" reuses.
