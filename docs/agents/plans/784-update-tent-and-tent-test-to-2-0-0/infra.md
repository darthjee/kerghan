# Infra Plan: Update tent and tent-test to 2.0.0

Main plan: [plan.md](plan.md)

## Shared contracts
- Ignore only `proxy/dev_configuration/.configured`; the prod and standalone markers are committed.

## Implementation Steps

### Step 1 — Bump the images
Run `scripts/bump_tent.sh 2.0.0` (needs docker; it only calls docker) and `scripts/bump_tent.sh --check`.

### Step 2 — Ignore the dev marker
Add `proxy/dev_configuration/.configured` to `.gitignore`.

## Files to Change
- `images`, `docker-compose.yml`, `.circleci/config.yml` and the other copies the script syncs
- `.gitignore`

## CI Checks
- bats suite for `scripts/` and the image pin check (see `.circleci/config.yml`)
