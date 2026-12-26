# Issue: Backend: cross-project issue title search (dependency picker)

**Spec hub:** [docs/agents/specs/issue-dependencies/specs.md](docs/agents/specs/issue-dependencies/specs.md)

## Description
Add a search route over the caller's own issues, by title, across every project. The "Add a dependency" picker of
#745 needs it ([frontend.md](docs/agents/specs/issue-dependencies/frontend.md)).

## Problem
Issues can only be listed per project (`projects/:projectId/issues.json`), and a user can have up to 100 projects,
so the frontend cannot fan out on each keystroke.

## Expected Behavior
- Returns matches across several projects; never another user's issues or a deleted project's issues.
- Open and closed issues, newest first.
- Joins the route access matrix (401, `OriginGuard`, `X-Skip-Cache`, `user-scoped`); invalid values answer `400`.
- LIKE wildcards in `search` are literal.
- A search with no match, a page past the end, or a user with no projects answers `200` with an empty list.
- No internal id, GitHub id or `user_id` in the response; bodies are never selected.

## Solution
- `POST /issues/search.json`, body `{ search?, page?, perPage? }`, with the validation and defaults of the issue
  listing (`search` trimmed, at most 100 characters, case-insensitive literal substring of the title, LIKE-escaped;
  `page` default 1; `perPage` default 50, maximum 100). No `state` filter: the picker always wants both.
- Answers `200` `{ issues, pagination }`, each row `{ id, title, state, projectId, projectName }`, ordered
  `created_at` desc then `id` desc.
- One query joining the issues to the caller's live projects; no per-project loop.
- This is the one issue route not nested under a project, since it spans all of them.
- Every "Every route" rule of the Issues module applies (`JwtGuard`, `OriginGuard`, `user-scoped`, thin controller).
  No rate limit, like the other reads.
- No proxy change: Tent already forwards every `.json` request and does not cache responses with `X-Skip-Cache`.
- No new index in this issue: the result set is bounded by the per-user project and per-project issue caps.
- Out of scope: the picker itself (#745), searching bodies, filtering by project or state.
- Update in the same PR: the spec (`api.md`, and the picker bullet of `frontend.md`) and the route docs
  (`docs/agents/backend/routes/issues.md` and its pages).

### Dependencies

Blocks #745.
