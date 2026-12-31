# Plan: Fold the issue-dependencies spec into permanent docs

Issue: [742-fold-the-issue-dependencies-spec-into-permanent-docs.md](../../issues/742-fold-the-issue-dependencies-spec-into-permanent-docs.md)

## Overview
Fold the four parts of the issue-dependencies spec into the permanent docs named by its Fold map, remove the spec and its index row, and repoint the references in `backend/` comments. Documentation and comments only.

Spec: [Issue dependencies ("blocked by")](docs/agents/specs/issue-dependencies/specs.md)
Spec revision: `sha256:ae57a6724cb9a5f585bc78f7dfd3aee3f9a2bee9f16ca0acbb6e0df2dee6cd2f`
The spec wins on technical detail; the issue on scope.

## Agents involved

- architect (this file): all `docs/agents` edits
- [backend](backend.md): comment repointing

## Shared contracts

Destinations the backend comments point at (anchors are GitHub heading slugs):

- `model.md` -> `docs/agents/modules/issues/data-model.md#issues_dependencies`
- `sync.md` -> `docs/agents/modules/issues/sync.md#dependencies` (operations: `#dependency-github-operations`, push: `#dependency-push`, pull: `#dependency-pull`)
- `api.md` -> `docs/agents/backend/routes/issues/dependencies.md` (object: `#dependency-object`)

## Implementation Steps

### Step 1 — Fold into the permanent docs (architect)
Run `spec_fold_check` first. Merge each part into its destination in present tense, following the built code where it differs, with its "Required tests" section and the footer ``> Folded from spec `docs/agents/specs/issue-dependencies/specs.md` by #742.``. `backend/routes/issues.md` and `modules/issues/frontend.md` also carry the footer. Index the tests in `modules/issues/required-tests.md`. Replace every `specs/issue-dependencies/` link.
Relies on: [model.md](../../specs/issue-dependencies/model.md), [sync.md](../../specs/issue-dependencies/sync.md), [api.md](../../specs/issue-dependencies/api.md), [frontend.md](../../specs/issue-dependencies/frontend.md)

### Step 2 — Remove the spec (architect)
Delete `docs/agents/specs/issue-dependencies/`, set "Active specs" to "None." and record the dependencies in the "Issues and Projects" row of "Completed specs" in `docs/agents/specs.md`.

## CI Checks
- `backend`: lint through `docker-compose` (backend agent)
- `spec_fold_check --verify`, no remaining `specs/issue-dependencies` reference outside historical issue and plan files, relative links resolve
