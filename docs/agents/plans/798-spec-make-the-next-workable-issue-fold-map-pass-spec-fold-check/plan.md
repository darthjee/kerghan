# Plan: Spec: make the next-workable-issue Fold map pass spec_fold_check

Issue: [798_spec](../../issues/798-spec-make-the-next-workable-issue-fold-map-pass-spec-fold-check.md)

## Overview

Docs-only fix of the next-workable-issue spec so its `spec_fold_check` preflight passes. The work
is in `docs/agents/`, which the architect owns, so there is no agent split.

## Context

The checker splits the section names of a Fold map row on commas, so a heading containing a comma
never matches its row.

## Implementation Steps

### Step 1 — Rename the heading

Rename `## Access, credentials, rate limits and logging` to `## Access and logging` in the four
parts and in their rows of the Fold map. Update any links to the old anchor.

### Step 2 — Fix the sub-issues API destination

Point the `sub-issues.md`: API row at `docs/agents/backend/routes/issues/sub-issues.md` and keep
`docs/agents/backend/routes/issues/errors-and-validation.md` (codes).

### Step 3 — Run the preflight

Run `spec_fold_check` for `docs/agents/specs/next-workable-issue/specs.md` and issue 752.

## Files to Change

- `docs/agents/specs/next-workable-issue/labels.md`
- `docs/agents/specs/next-workable-issue/sub-issues.md`
- `docs/agents/specs/next-workable-issue/import.md`
- `docs/agents/specs/next-workable-issue/next-issue.md`
- `docs/agents/specs/next-workable-issue/specs.md`
