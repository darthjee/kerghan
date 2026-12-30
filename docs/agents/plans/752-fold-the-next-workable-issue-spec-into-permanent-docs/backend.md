# Backend Plan: Fold the next-workable-issue spec into permanent docs

Main plan: [plan.md](plan.md)

## Implementation Steps

### Step 1 — Repoint code comments
After the architect has written the destinations, change every comment in `backend/src` that names
`docs/agents/specs/next-workable-issue/` to the permanent page and anchor that now holds the rule.
Comments only; no behaviour change.

## Files to Change
- Files under `backend/src/` matching `specs/next-workable-issue`

## CI Checks
- `backend`: `docker-compose run --rm kerghan_app yarn lint` (lint job)
