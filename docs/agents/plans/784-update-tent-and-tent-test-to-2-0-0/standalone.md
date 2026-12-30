# Standalone Plan: Update tent and tent-test to 2.0.0

Main plan: [plan.md](plan.md)

## Shared contracts
- Create `standalone/vault/tent/configuration/.configured` with `{"method":"committed"}`.
  The configuration is mounted read-only, so without it Tent 2.0.0 logs a failed marker write on
  every request.

## Implementation Steps

### Step 1 — Commit the marker
Add it and confirm the standalone image build includes it (dockerignore does not exclude it).

## Files to Change
- `standalone/vault/tent/configuration/.configured`
- docs under `docs/agents/standalone/` only if they list the configuration files
