# Spec: make the next-workable-issue Fold map pass spec_fold_check

## Context

This is a prerequisite of #752, which folds the next-workable-issue spec into the permanent docs.
The `spec_fold_check` preflight of that spec fails with `complete-map`, so the fold cannot start.

The checker splits the section names of a `## Fold map` row on commas, so the heading
`Access, credentials, rate limits and logging` never matches its row in `labels.md`,
`sub-issues.md`, `import.md` and `next-issue.md` of `docs/agents/specs/next-workable-issue/`.

Separately, the map sends the `sub-issues.md` API section to `backend/routes/issues/issues.md`,
but `backend/routes/issues/sub-issues.md` already documents those routes.

## What needs to be done

Docs only, under `docs/agents/specs/next-workable-issue/`:

- Rename the heading `Access, credentials, rate limits and logging` to `Access and logging` in the
  four parts and in their Fold map rows in `specs.md`, updating any links to the old anchor.
- Change the Fold map row of `sub-issues.md`: API to
  `docs/agents/backend/routes/issues/sub-issues.md` and
  `docs/agents/backend/routes/issues/errors-and-validation.md` (codes).

## Acceptance criteria

- [ ] `spec_fold_check` passes for the hub and fold issue #752 once merged.
