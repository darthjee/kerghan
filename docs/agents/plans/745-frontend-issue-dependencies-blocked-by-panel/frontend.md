# Frontend Plan: Frontend: issue dependencies ("Blocked by" panel)

Main plan: [plan.md](plan.md)

## Overview
A self-contained `DependencyPanel` under `components/resources/issues/dependencies/`, following `LinkPanel`
(component, controller, rendering helper), rendered after the link panel.

## Context
The routes of #744 are live. The picker also needs `issues/search.json` (#755), so implement this only after
#755 is merged.
Spec: [Issue dependencies ("blocked by")](../../specs/issue-dependencies/specs.md)
Spec revision: `sha256:4d2eb493da6d446a4264c2c8479ce9a5d54627a9b6b14d2976fe41bbf38e2c85`
The spec wins on technical detail; the issue on scope.

## Steps

- [01 — Client methods](frontend/01-client.md)
- [02 — Lists, loading and Remove](frontend/02-panel.md)
- [03 — Add picker](frontend/03-picker.md)
- [04 — Page wiring and static checks](frontend/04-wiring.md)

## CI Checks
- `frontend`: `docker-compose run --rm kerghan_fe yarn coverage` (CI job: `jasmine`)
- `frontend`: `docker-compose run --rm kerghan_fe yarn lint` (CI job: `frontend-checks`)

## Notes
- The route docs say "array", but the backend wraps it: `{ blockedBy }`, `{ blocking }`, and add/remove
  `{ blockedBy, blockedByCount }`. Follow the code.
- #755's response is not built yet; the expected shape is in step 01. Check it against the merged code.
- The hub's frontend intro mentions a list badge; its detailed section and the issue say none. Add none.
- Specs mirror the source paths under `frontend/specs/`; JSDoc on public code; files at most 300 lines.
