# Standalone Plan: Fix failing Standalone tests

Main plan: [plan.md](plan.md)

## Overview
Test 547 in `standalone/test/phpmyadmin.bats` sets `image-tag=$OLDER_VERSION` (derived from `KERGHAN_VERSION`). From 0.15.0 on, that is `0.14.0`, which ships phpMyAdmin, so the expected hint is not printed. The client is correct.

## Context
`standalone/bin/kerghan` sets `FIRST_PHPMYADMIN_VERSION="0.14.0"`. `standalone/test/update.bats` already reads `FIRST_UPDATE_VERSION` from the client and derives `BELOW_FIRST_VERSION` from it.

## Implementation Steps

### Step 1 — Derive the pre-phpMyAdmin version
In `standalone/test/phpmyadmin.bats`, after `load helpers/setup`, read `FIRST_PHPMYADMIN_VERSION` from `$KERGHAN` with `sed`, and derive `BELOW_PHPMYADMIN_VERSION` with the same patch / minor / major fallback as `BELOW_FIRST_VERSION` in `update.bats` (`0.14.0` gives `0.13.0`). Use it as the `image-tag` in the test "an explicit image-tag older than the phpMyAdmin release gets a hint and no port". The code must run on bash 3.2.

### Step 2 — Document the rule in the test helper
In the header comment of `standalone/test/helpers/setup.bash`, state that a test about a feature gated on a fixed version must derive its versions from that constant, not from `OLDER_VERSION`.

## Files to Change
- `standalone/test/phpmyadmin.bats` — derive the version from the constant and use it in the failing test.
- `standalone/test/helpers/setup.bash` — header comment only.

## CI Checks
- `standalone`: `docker-compose run --rm standalone_tests` (CI job: `standalone_tests`)
- `standalone`: `docker-compose run --rm standalone_tests_bash32` (CI job: `standalone_tests_bash32`)

## Notes
- To confirm the fix survives a bump, run the suite on a throwaway copy bumped with `scripts/bump_version.sh 0.15.0`. Do not commit the bump.
- Unblocking the 0.15.0 release (PR #780) is out of scope; the repository owner handles it.
