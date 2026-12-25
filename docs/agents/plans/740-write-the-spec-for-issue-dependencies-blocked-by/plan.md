# Plan: Write the spec for issue dependencies (blocked by)

Issue: [740-write-the-spec-for-issue-dependencies-blocked-by.md](../../issues/740-write-the-spec-for-issue-dependencies-blocked-by.md)

## Overview

Write the feature spec hub for issue dependencies ("blocked by" relationships between Kerghan
issues), as the generation sub-issue of #739's Flow A split, carrying forward #739's product
decisions and pinning down what it left open (GitHub App permission, error codes, exact schema).
This is cross-cutting docs work with no backend/frontend/infra code to touch, so there is no
specialist agent owner — the architect writes it directly.

## Context

#739 is the Epic (directed "blocked by" relationship, GitHub-sync when both sides are linked,
analysis only — no enforcement). #740 is its generation sub-issue: create the hub and its parts,
set `Status`/`Folded by`, and add the row to `docs/agents/specs.md`.

Spec: [Issue dependencies ("blocked by")](docs/agents/specs/issue-dependencies/specs.md)
Spec revision: `sha256:cc1640f521c4dade3bf518ef0a6d3633126c3d045c66ca4ce403d080660d4de9`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Write the hub and its four parts

Create `docs/agents/specs/issue-dependencies/specs.md` (the hub: `Status: Ready`, `Origin: #739`,
`Folded by: #742`, `## Parts`, `## Fold map`) and its four parts — `model.md`, `sync.md`, `api.md`,
`frontend.md` — carrying forward every decision from #739 and pinning down the GitHub App
permission (working assumption `issues: write`, confirmed by a new opt-in live-mode contract spec,
not from reading GitHub's docs further), the exact error codes
(`ISSUE_SELF_DEPENDENCY`/`ISSUE_DEPENDENCY_ALREADY_EXISTS`/`ISSUE_DEPENDENCY_NOT_FOUND`), and the
exact table/column names (`issues_dependencies`). Each part ends with its own "Required tests"
section, and `sync.md`/`api.md`/`frontend.md` each state the "analysis only, no enforcement" scope
explicitly.
Relies on: [specs.md](../../specs/issue-dependencies/specs.md#parts), every part in full.

### Step 2 — Index the hub

Add the hub's row to `docs/agents/specs.md`'s `## Active specs` table (Spec, Summary, Status).
Relies on: [specs.md](../../specs/issue-dependencies/specs.md).

## Files to Change

- `docs/agents/specs/issue-dependencies/specs.md` — the hub (new).
- `docs/agents/specs/issue-dependencies/model.md` — the data model part (new).
- `docs/agents/specs/issue-dependencies/sync.md` — the GitHub sync part (new).
- `docs/agents/specs/issue-dependencies/api.md` — the API part (new).
- `docs/agents/specs/issue-dependencies/frontend.md` — the frontend part (new).
- `docs/agents/specs.md` — add the Active specs row for the hub.

## Notes

- Both steps are already done and committed on this branch (`issue-740`), pushed to GitHub as
  `79368a4`: this plan documents what was written rather than preceding it, since the generation
  work happened directly during the `discuss-issue` session for #740.
- The GitHub App permission for the dependency write calls (`issues: write`, assumed) is confirmed
  empirically by the opt-in live-mode contract spec the implementation issues will add — not a
  blocking gap for this generation issue itself.
- No cycle detection in v1, no sync for a dependency where either side is unlinked, no "ghost"
  dependency to a GitHub issue with no matching Kerghan issue — all deliberate v1 exclusions carried
  from #739, restated in the spec.
