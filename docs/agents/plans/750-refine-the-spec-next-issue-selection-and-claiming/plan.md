# Plan: Refine the spec: next-issue selection and claiming

Issue: [750-refine-the-spec-next-issue-selection-and-claiming.md](../../issues/750-refine-the-spec-next-issue-selection-and-claiming.md)

## Overview
Documentation only. Write the issue's decisions into the next-issue and bulk import parts of the
spec, keep the other parts and the hub consistent, and move the hub to `Ready`.

## Context
`next-issue.md` and `import.md` still list open questions. The issue's `## Solution` settles all
of them; it is the text to fold into the spec. This is the last enhancement (#748 and #749 are
closed).

Spec: [Spec: Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:6f9316f2d54a4ff98604e859bd7c8fbf678540b8c252d38553e36493c83fa495`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Refine the two parts
In `next-issue.md`: add the claim id, release body, renew route and the two claim error codes,
closing-ends-the-claim, ordering, counts, label array limits, rate-limit defaults, and required
tests for each. Replace "Open questions" with "None.".

In `import.md`: replace the in-request execution with the `issues.import` job (state table, routes,
failure reasons, restart, guards), and add the listing rules, the reconcile enqueue for parent and
blocked-by data, the unlinked-issue skip record, the refresh behaviour and cooldown, and the "no
unlink all" decision, with required tests. Replace "Open questions" with "None.". Give each new
`##` section a clear name for the Fold map.

Relies on: [next-issue.md](../../specs/next-workable-issue/next-issue.md),
[import.md](../../specs/next-workable-issue/import.md), and the module rules in
[sync.md](../../modules/issues/sync.md) and [github-link.md](../../modules/issues/github-link.md).

### Step 2 — Make the rest consistent
- `frontend.md`: import running state, status polling, result and failure display (also after a
  refresh), and release from the UI without a claim id. Remove the link to import.md's open
  questions.
- Hub: scope, product decision ("Claiming" gains renewal and ends on close; "Coverage" runs as a
  job and skips unlinked issues), revisited decisions (worker import, skip record written by
  unlink), and `## Fold map` rows for every new section. Drop the "Open questions" wording of rows
  only if the sections are removed; they stay, with "None.".
- `sub-issues.md` and `labels.md`: check for statements the decisions contradict.
- Set `Status` to `Ready` in the hub and in the row of `docs/agents/specs.md`.

Relies on: [specs.md](../../specs/next-workable-issue/specs.md#fold-map) and
[the spec conventions](../../specs.md#pipeline-specs).

## Files to Change
- `docs/agents/specs/next-workable-issue/next-issue.md` — claims, ordering, counts, limits.
- `docs/agents/specs/next-workable-issue/import.md` — job, listing, reconciles, skip record, refresh.
- `docs/agents/specs/next-workable-issue/frontend.md` — import progress and results.
- `docs/agents/specs/next-workable-issue/specs.md` — scope, decisions, Fold map, status.
- `docs/agents/specs.md` — status of the spec's row.

## Notes
- No code, migration or test changes.
- Renewal goes beyond #746, which names only claim and release.
- The `issue_dependencies_summary` and `parent_issue_url` fields are documented in GitHub's list
  response; they are only a hint, and the contract spec records them.
- The permanent module docs are not edited here; the fold issue (#752) does that.
