# Plan: Frontend: show a 'backend unavailable' message on 502/504

Issue: [618-frontend-show-a-backend-unavailable-message-on-502-504.md](../../issues/618-frontend-show-a-backend-unavailable-message-on-502-504.md)

## Overview
Make `ApiClient` surface a fixed "temporarily unavailable" message for an empty/non-JSON `502`/`504`, and keep the repository Add flow from blaming GitHub for a proxy `502`.

See [frontend.md](frontend.md) for the full plan.
