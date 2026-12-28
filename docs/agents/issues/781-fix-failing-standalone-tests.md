# Issue: Fix failing Standalone tests

## Description

The CircleCI jobs `standalone_tests` and `standalone_tests_bash32` fail on the `release/0.15.0` PR (#780), while they pass on `main`. In both jobs a single test fails, in `standalone/test/phpmyadmin.bats`:

```
not ok 547 an explicit image-tag older than the phpMyAdmin release gets a hint and no port
#   `assert_output_contains "phpMyAdmin needs image 0.14.0 or newer"' failed
```

## Problem

The test configures `image-tag=$OLDER_VERSION`, which `standalone/test/helpers/setup.bash` derives from the client's current `KERGHAN_VERSION`. phpMyAdmin first shipped in the fixed version `0.14.0` (`FIRST_PHPMYADMIN_VERSION` in `standalone/bin/kerghan`).

| Current version | `OLDER_VERSION` | Has phpMyAdmin? | Test |
|---|---|---|---|
| 0.14.0 | 0.13.0 | no | passes |
| 0.15.0 | 0.14.0 | yes | fails |

The client behaves correctly; only the test is wrong.

## Expected Behavior

- `standalone_tests` and `standalone_tests_bash32` pass, on the current version and after any version bump.
- The test still checks that an image tag older than the phpMyAdmin release gets the hint and no port.

## Solution

- In `standalone/test/phpmyadmin.bats`, use a version derived from `FIRST_PHPMYADMIN_VERSION` (read from the client) as the image tag without phpMyAdmin, instead of `OLDER_VERSION`. Follow the `FIRST_UPDATE_VERSION` / `BELOW_FIRST_VERSION` pattern of `standalone/test/update.bats`.
- In `standalone/test/helpers/setup.bash`, add to the header comment that a test about a feature gated on a fixed version must derive its versions from that constant, not from `OLDER_VERSION`.

### Scope

- Only the standalone tests change. The client, the images and existing installs are not affected.
- No other test needs a change: with this test using `0.13.0`, the whole suite (768 tests) passed on copies of the repository bumped to 0.15.0, 0.15.1 and 1.0.0 (`bats/bats:1.11.0` image).
- No new CI job or release script step: the CI of the release PR already catches this kind of breakage.
- Out of scope: unblocking the 0.15.0 release, which the repository owner will handle.

### Alternatives considered

- Hardcoding `0.13.0` also works, but deriving from the constant keeps the test at the version boundary and follows the pattern of `update.bats`.
- A CI job running the suite with a bumped version on every PR was rejected: it doubles the suite's run for a rare kind of failure.

### Testing

- Both standalone suites pass, also on a copy bumped with `scripts/bump_version.sh 0.15.0`.
