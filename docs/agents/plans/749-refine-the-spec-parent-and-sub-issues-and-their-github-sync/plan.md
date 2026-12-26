# Plan: Refine the spec: parent and sub-issues and their GitHub sync

Issue: [749-refine-the-spec-parent-and-sub-issues-and-their-github-sync.md](../../issues/749-refine-the-spec-parent-and-sub-issues-and-their-github-sync.md)

## Overview
Docs only: apply the issue's `## Solution` to the parent/sub-issues part of the next-workable-issue
spec, and keep the rest of the hub consistent with it.

## Context
The issue already answers every open question of `sub-issues.md`. No code changes.

Spec: [Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:4fad98d17b753ea836e16048749af4890d920fd1565829a189d843a31d7bf195`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Rewrite the parent/sub-issues part
In `sub-issues.md`, apply every subsection of the issue's `## Solution` and
`## Additional required tests`: endpoints and operations, the unique index on `child_issue_id`,
sync rules, cross-owner pairs (`syncState` `local`), cycle and limit codes with their check order,
and locking. Drop the "not yet confirmed" note. Replace the open-question list with "None.", as
`labels.md` does. Keep the section names, so the fold map rows still match.
Relies on: [sub-issues.md](../../specs/next-workable-issue/sub-issues.md)

### Step 2 — Keep the rest of the hub consistent
- `specs.md`: "Product decision" says `epic` covers every descendant; the "Revisited decisions"
  allowlist row names `POST .../sub_issues` and `DELETE .../sub_issue`.
- `next-issue.md`: the `epic` field and candidate rule say "descendant"; the walk may cross the
  caller's other projects, candidates stay in the requested repository. Add the nested-descendant
  test.
- `frontend.md`: the parent panel's three new refusals and `failed` badge; the picker uses
  `POST /issues/search.json`.
- Check the `## Fold map` still covers every part and section. Leave `Status` as `Drafting`
  while #750 is open.
Relies on: [the hub](../../specs/next-workable-issue/specs.md),
[next-issue.md](../../specs/next-workable-issue/next-issue.md),
[frontend.md](../../specs/next-workable-issue/frontend.md)

## Files to Change
- `docs/agents/specs/next-workable-issue/sub-issues.md` — the refined part
- `docs/agents/specs/next-workable-issue/specs.md` — product decision and revisited decisions
- `docs/agents/specs/next-workable-issue/next-issue.md` — `epic` wording and test
- `docs/agents/specs/next-workable-issue/frontend.md` — parent panel

## Notes
- #750 also edits `next-issue.md`; keep this change limited to the `epic` wording to avoid conflicts.
