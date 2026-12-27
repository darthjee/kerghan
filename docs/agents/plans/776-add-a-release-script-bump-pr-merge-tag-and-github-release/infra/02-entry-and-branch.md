# Entry point, arguments, preflight and branch
`scripts/release.sh` sources every part, runs `main` and ends with `{ main "$@"; exit; }`; `set -euo pipefail`; bash 3.2 compatible. Each part starts with a header comment naming the globals and functions it uses.

- `args.sh`: `[X.Y.Z] [--yes] [--dry-run] [--help]`; bad input exits `2`. The help says `--yes` includes the tag, which deploys and publishes.
- `preflight.sh`: clean tree (untracked included), `git` and authenticated `gh`, `git fetch --prune --tags origin`. Remember the original checkout and restore it in an `EXIT` trap.
- `branch.sh`: default version from the README "Next Release" on `origin/main`; require a version higher than the latest tag; stop on a leftover `release/X.Y.Z` branch (local or remote) or open PR; create it from `origin/main`; run `scripts/bump_version.sh X.Y.Z`; commit. `--dry-run` stops here.

Unlike Pidgey, running with no arguments releases the README "Next Release", as the issue defines, and the confirmations protect the merge and tag.

## Files to Change
- `scripts/release.sh` — new, executable
- `scripts/release/args.sh`, `preflight.sh`, `branch.sh` — new
- `scripts/test/release.bats`, `scripts/test/helpers/release.bash`, `scripts/test/stubs/gh` — new: real `git` against a local bare remote (not the existing `git` stub), stubbed `gh`
