# Test environments and CI
`scripts_tests` already runs every file in `scripts/test/`. Add what the new suites need.

- Add `git` to `dockerfiles/scripts_tests/Dockerfile`.
- Keep `git` installed in `dockerfiles/bats_bash32/Dockerfile` (today it is removed after building).
- Add a `scripts_tests_bash32` service to `docker-compose.yml`, mounting the repository read-only and running `release.bats` and `bump_version.bats`.
- Add a step running those two files to the `standalone_tests_bash32` CircleCI job.

## Files to Change
- `dockerfiles/scripts_tests/Dockerfile`, `dockerfiles/bats_bash32/Dockerfile`
- `docker-compose.yml`
- `.circleci/config.yml`
