# Infra Plan: Release script: check scripts/release.sh and add it if missing

Main plan: [plan.md](plan.md)

## Overview
Close the two gaps of the safety checklist in the existing release scripts. No new script, no resume step.

## Context
`scripts/release.sh` with no arguments releases the README "Next Release", and
`scripts/bump_version.sh` writes files without checking them first and bumps twice when run twice
with no argument.

## Implementation Steps

### Step 1 — Script changes and tests
- `scripts/release/args.sh`: no arguments prints the usage and exits 0 (before any `git`/`gh` call).
  The version stays optional with `--yes`/`--dry-run`. Update the usage text.
- `scripts/bump_version.sh`: require `X.Y.Z` (no arguments prints the usage, exit 0, no change);
  before writing anything, check that every edited file holds the line each expression rewrites
  (keep the files that are optional today, skipped when absent). Keep bash 3.2 and BSD/GNU/BusyBox
  compatibility.
- `scripts/test/release.bats`, `scripts/test/bump_version.bats`: cover the above; fix fixtures or
  tests that relied on the old behaviour.

### Step 2 — Docs
- `docs/agents/architecture/infra/releases.md`: no-argument usage for both scripts, check before
  write, rerun safety, and that there is deliberately no resume step.

## Files to Change
- `scripts/release/args.sh`, `scripts/bump_version.sh`
- `scripts/test/release.bats`, `scripts/test/bump_version.bats`
- `docs/agents/architecture/infra/releases.md`

## CI Checks
- `scripts`: `docker-compose run --rm scripts_tests` (CI job: `scripts_tests`)
- `scripts`: `docker-compose run --rm scripts_tests_bash32` (CI job: `standalone_tests_bash32`)

## Notes
- Releasing the README "Next Release" now needs a flag or the explicit version.
