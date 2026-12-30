# Architect Plan: Fold the next-workable-issue spec into permanent docs

Main plan: [plan.md](plan.md)

## Implementation Steps

### Step 1 — Write the destinations
`spec_fold_check` passes (run before any edit). Write every `## Fold map` destination in present
tense, checked against the merged code (the code wins where they differ), each section that received
content ending with ``> Folded from spec `docs/agents/specs/next-workable-issue/specs.md` by #752.``.
Also update `architecture/security.md` and `modules/integrations/github-service/api.md` (all current
GitHub write operations), and replace every deferral to the spec in the permanent docs.
Relies on: the [hub](../../specs/next-workable-issue/specs.md#fold-map) and all its parts.

### Step 2 — Remove the spec
Delete `docs/agents/specs/next-workable-issue/`, its row in `docs/agents/specs.md`, add the
"Completed specs" row, and run `spec_fold_check --verify`.

## Files to Change
- The Fold map destinations under `docs/agents/`
- `docs/agents/architecture/security.md`, `docs/agents/modules/integrations/github-service/api.md`
- `docs/agents/specs.md`, `docs/agents/specs/next-workable-issue/` (removed)
