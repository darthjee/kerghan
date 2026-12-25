# Plan: Write the spec for the next-workable-issue endpoint

Issue: [747-write-the-spec-for-the-next-workable-issue-endpoint.md](../../issues/747-write-the-spec-for-the-next-workable-issue-endpoint.md)

## Overview

Write the pipeline spec for #746 under `docs/agents/specs/next-workable-issue/`: a hub and five parts, plus its row in `docs/agents/specs.md`. Documentation only.

## Context

The product decisions are in #746 and the depth, parts and Fold map destinations are in this issue. The conventions for a pipeline spec are in `docs/agents/specs.md`. The architect owns the whole change.

Spec: [Spec: Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:588b75aa976e4a678ad9dbc3912a059f706df971caa3263e48a3a37a21cd73c1`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Write the five parts

Write `labels.md`, `sub-issues.md`, `import.md`, `next-issue.md` and `frontend.md`, following the module docs under `docs/agents/modules/issues` and `docs/agents/backend/routes/issues`. Each states its access scoping, credential boundary, rate limits and logging where it adds a route or GitHub call, and ends with "Required tests". Unsettled technical points go under "Open questions" for the matching enhancement (#748, #749, #750). State explicitly the existing decisions the issue lists as revisited.

### Step 2 — Write the hub and index it

Create `specs.md` with the fields `Status: Drafting`, `Origin: #746` and `Folded by: #752`, then Goal, Scope, `## Parts` and `## Fold map`. The map covers every part and every hub `##` section except `## Parts` and `## Fold map`. Add a second row to Active specs in `docs/agents/specs.md`, leaving the issue-dependencies row untouched.

## Files to Change

- `docs/agents/specs/next-workable-issue/specs.md` — new hub
- `docs/agents/specs/next-workable-issue/{labels,sub-issues,import,next-issue,frontend}.md` — new parts
- `docs/agents/specs.md` — new Active specs row

## Notes

- The issue-dependencies work (#739) may still be in implementation: link its spec, or the permanent docs if it has been folded by then.
- Check that relative links resolve; there is no code and no test suite to run.
