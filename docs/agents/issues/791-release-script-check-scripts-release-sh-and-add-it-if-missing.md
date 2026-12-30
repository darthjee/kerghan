# Release script: check scripts/release.sh and add it if missing

## Context

`scripts/release.sh` already exists, with its parts in `scripts/release/`, bats tests in
`scripts/test/release.bats` and release docs in `docs/agents/architecture/infra/releases.md`.
It must be checked against the shared safety checklist for release scripts (reference:
[Pidgey](https://github.com/darthjee/pidgey/blob/main/scripts/release.sh)), and only what is
missing must be fixed. No new script is written.

## Check result

Two checklist items are not met. Every other item already is.

- "No arguments only prints the usage": `scripts/release.sh` with no arguments releases the
  README "Next Release". `scripts/bump_version.sh` with no arguments bumps to it.
- "The bump runs all its checks before writing and is harmless to run twice":
  `scripts/bump_version.sh` writes file by file without checking that each file holds the line it
  rewrites (a missing line is silently skipped), and running it twice with no argument bumps twice.

"Branch names parsed with a strict pattern / only own release PRs resumed" and the registry wait
do not apply: the script has no resume step and waits on no registry.

## What needs to be done

- `scripts/release.sh`: with no arguments, print the usage, exit 0 and do nothing. The version
  stays optional when another argument is given (`--yes`, `--dry-run`).
- `scripts/bump_version.sh`: require the `X.Y.Z` argument (no arguments only prints the usage),
  and check every file it edits for the line to rewrite before writing any of them.
- Resume step: none. It is optional; a stopped run already prints the manual steps left.
- Update the bats tests and `docs/agents/architecture/infra/releases.md`.

## Acceptance criteria

- [ ] `scripts/release.sh` with no arguments prints the usage, exits 0 and calls neither `gh` nor
  a mutating `git` command
- [ ] `scripts/bump_version.sh` with no arguments prints the usage and changes nothing
- [ ] `scripts/bump_version.sh` changes nothing when a file it edits lacks its expected line
- [ ] Running `scripts/bump_version.sh X.Y.Z` twice leaves the same result as running it once
- [ ] The docs state the above and that there is no resume step
