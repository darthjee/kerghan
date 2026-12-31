# backend Plan: Fold the issue-dependencies spec into permanent docs

Main plan: [plan.md](plan.md)

## Shared contracts

The spec folder `docs/agents/specs/issue-dependencies/` is removed by this PR. Its content moves to:

- `model.md` -> `docs/agents/modules/issues/data-model.md#issues_dependencies`
- `sync.md` -> `docs/agents/modules/issues/sync.md#dependencies` (operations: `#dependency-github-operations`, push: `#dependency-push`, pull: `#dependency-pull`)
- `api.md` -> `docs/agents/backend/routes/issues/dependencies.md` (object: `#dependency-object`)

Spec: [Issue dependencies ("blocked by")](docs/agents/specs/issue-dependencies/specs.md)
Spec revision: `sha256:ae57a6724cb9a5f585bc78f7dfd3aee3f9a2bee9f16ca0acbb6e0df2dee6cd2f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Repoint comments
Replace every `specs/issue-dependencies/` reference in `backend/` comments with the matching destination above. Comments only, no code change.
Relies on: [hub Fold map](../../specs/issue-dependencies/specs.md#fold-map)

## Files to Change
- `backend/src/**` — the files listed by `grep -rn "specs/issue-dependencies" backend/src`

## CI Checks
- `backend`: lint through `docker-compose`
