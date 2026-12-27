# Infra Plan: Add a release script: bump, PR, merge, tag and GitHub release

Main plan: [plan.md](plan.md)

## Overview
One command releases Kerghan: bump, PR, CI wait, squash merge, tag and GitHub release. It pushes the tag only; CircleCI deploys and publishes.

## Context
The issue holds the full behaviour (flow, rules, edge cases, exit codes). Reference implementation: `/Users/darthjee/projetos/orca/pidgey/scripts/release.sh` and `scripts/release/`; its guide is `~/messages/release-script.md`. Copy the structure, leaving out targets, client packages, registry wait and resume.

## Steps

- [01 — Portable version bump](infra/01-portable-bump.md)
- [02 — Entry point, arguments, preflight and branch](infra/02-entry-and-branch.md)
- [03 — PR, CI waits and merge](infra/03-pr-ci-merge.md)
- [04 — Tag and GitHub release](infra/04-tag-and-release.md)
- [05 — Mark latest after the assets upload](infra/05-latest-after-upload.md)
- [06 — Test environments and CI](infra/06-test-environments.md)
- [07 — Documentation](infra/07-docs.md)

## CI Checks
- `scripts/`: `docker-compose run --rm scripts_tests` (CI job: `scripts_tests`)
- bash 3.2: `docker-compose run --rm scripts_tests_bash32`, the service added in step 06 (CI job: `standalone_tests_bash32`)
- `.circleci/config.yml`: `docker-compose run --rm circleci config validate`

## Notes
- The script runs on the host and needs only `git`, `gh` and a shell. Use `gh --jq` for JSON, never `jq`.
- The required check is the `test` check run (app `circleci-checks`, the CircleCI workflow). The `ci/circleci: *` commit statuses and Codacy/GitGuardian checks must also pass.
- `main` has no branch protection, so "mergeable" alone proves nothing.
- A `--dry-run` leaves the local `release/X.Y.Z` branch; print how to delete it, or the next run stops on it.
- The end-to-end flow can only be proven by the first real release.
