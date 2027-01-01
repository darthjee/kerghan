# Plan: Write issue activity graph spec

Issue: [822-write-issue-activity-graph-spec.md](../../issues/822-write-issue-activity-graph-spec.md)

## Overview

Create the pipeline spec of the opt-in issue activity graph (hub and four parts) from the
decisions of #808, and list it as active. Documentation only, owned by the architect.

## Context

The issue declares `docs/agents/specs/epic-issue-activity-graph/specs.md`, which does not exist
because this is the Spec Generation issue that creates it. Fields: `Status: Ready` unless an open
question remains, `Origin: #808`, `Folded by: #824`.

## Implementation Steps

### Step 1 — Write the hub and parts
Create `specs.md`, `data-model-and-privacy.md`, `collection-and-jobs.md`, `stats-api.md` and
`frontend.md`, each part ending with `Required tests`, following
`docs/agents/specs.md#pipeline-specs` and the conventions of the Repositories, Issues, Workers and
Integrations docs.

### Step 2 — Index the spec
Replace `None.` under `## Active specs` in `docs/agents/specs.md` with a table holding the hub's
row and status.

## Files to Change
- `docs/agents/specs/epic-issue-activity-graph/` — new hub and parts
- `docs/agents/specs.md` — Active specs row

## Notes
- Planned without the declared spec at `docs/agents/specs/epic-issue-activity-graph/specs.md`:
  generating it is this issue's own work (the spec pipeline's generation exemption).
- Implementation issues must also update the root `CLAUDE.md` boundary on GitHub credential use.
