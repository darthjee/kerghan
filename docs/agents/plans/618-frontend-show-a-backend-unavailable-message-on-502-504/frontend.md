# Frontend Plan: Frontend: show a 'backend unavailable' message on 502/504

Main plan: [plan.md](plan.md)

## Overview
All work is inside `frontend/`. `buildApiError` returns the message "Kerghan is temporarily unavailable. Please try again in a moment." for status `502`/`504` without `error.message`; `status`, `Retry-After`, `code`, `meta` are unchanged. Other statuses are unaffected.

## Context
Tent >= 1.4.0 (#617) answers an empty `502`/`504` when the backend is down. Today the UI shows `statusText` ("Bad Gateway") or "Request failed". Every backend call, reads included, goes through `ApiClient`, so `buildApiError` covers all error UIs.

## Steps

- [01 — Unavailable message in buildApiError](frontend/01-unavailable-message-in-build-api-error.md)
- [02 — Add flow: GitHub 502 only with a code](frontend/02-add-flow-502-needs-code.md)
- [03 — Integrations spec and docs](frontend/03-integrations-spec-and-docs.md)

## CI Checks
- `frontend`: run the Jasmine specs and ESLint through `docker-compose` (CI job: `frontend-checks`); never on the host.

## Notes
- Out of scope: proxy/Tent changes (#617), `fetch` network failures (`TypeError`), a global banner, `503`/`500`, `IssuesClient`, any change to `ApiError`.
- The change is harmless without #617 and can merge independently.
