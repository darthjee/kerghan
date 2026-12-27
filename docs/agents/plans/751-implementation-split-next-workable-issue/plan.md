# Plan: Implementation split: next workable issue

Issue: [751-implementation-split-next-workable-issue.md](../../issues/751-implementation-split-next-workable-issue.md)

## Overview
Split #751 into the implementation issues of the spec, then set the hub to `Implementing` in a docs-only PR. No code changes.

## Context
The spec is `Ready` and no implementation issues exist yet. The split is interactive and cannot be done by an autonomous fix run.

Spec: [Spec: Next workable issue](../../specs/next-workable-issue/specs.md)
Spec revision: `sha256:afb4d8df3e8d30575a221522e88bd7d38b104e5c01398d96a70a298277b9ab9c`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Run the spec-driven split (precondition, run by the user)
Run `/arcanum-split-issue 751`, using the split guidance in the issue. It creates the implementation issues and the coverage table, and commits nothing. **Do not do Step 2 until #751 lists its implementation sub-issues**: stop and report the run as blocked instead.

Relies on: [hub Fold map](../../specs/next-workable-issue/specs.md#fold-map)

### Step 2 — Set the hub to Implementing
Change the hub's `Status` and the "Next workable issue" row of the specs index from `Ready` to `Implementing`.

Relies on: [specs lifecycle](../../specs.md#status)

## Files to Change
- `docs/agents/specs/next-workable-issue/specs.md` — `Status` to `Implementing`
- `docs/agents/specs.md` — the spec's Status column to `Implementing`

## Notes
- Owner: architect (documentation only).
