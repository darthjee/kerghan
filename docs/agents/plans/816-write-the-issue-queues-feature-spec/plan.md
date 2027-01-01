# Plan: Write the issue-queues feature spec

Issue: [816-write-the-issue-queues-feature-spec.md](../../issues/816-write-the-issue-queues-feature-spec.md)

## Overview
Write the pipeline spec of issue queues (#806) under `docs/agents/specs/issue-queues/` and list it
as active. Documentation only, owned by the architect.

## Context
#806 settles the product decisions. The issue's "Enhancement decisions" fix the technical defaults.
Fold issue: #818.

## Implementation Steps

### Step 1 - Write the hub and parts
Create `specs.md` (hub fields, overview, parts index, Fold map) and one part per concern: data
model, API, next-issue selection, security, frontend. Each part ends in "Required tests".
Follow the conventions of `docs/agents/specs.md` and the existing Issues contracts in
`docs/agents/modules/issues.md` and `docs/agents/backend/routes/issues.md`.

### Step 2 - List the spec
Add the row to the Active specs table with status `Ready`.

## Files to Change
- `docs/agents/specs/issue-queues/*.md` - new spec hub and parts
- `docs/agents/specs.md` - Active specs row

## Notes
- Planned without the declared spec at `docs/agents/specs/issue-queues/specs.md`: writing it is
  this issue's deliverable (`Spec Generation`, hub with no git history).
- No product-owner, security or data-access run: the change touches docs only.
