#!/usr/bin/env bash
#
# release.sh - release Kerghan. Run scripts/release.sh --help for the usage.
#
# The per-concern logic lives in scripts/release/*.sh. The script never deploys
# or publishes by itself: it pushes the tag and CircleCI does the rest.
#
# It checks out other commits while running, so everything it needs is sourced
# first and its body is in main, parsed in full before the first checkout.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# ROOT is read by the sourced scripts.
# shellcheck disable=SC2034
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# shellcheck source-path=SCRIPTDIR source=release/args.sh
source "$SCRIPT_DIR/release/args.sh"
# shellcheck source-path=SCRIPTDIR source=release/preflight.sh
source "$SCRIPT_DIR/release/preflight.sh"
# shellcheck source-path=SCRIPTDIR source=release/branch.sh
source "$SCRIPT_DIR/release/branch.sh"
# shellcheck source-path=SCRIPTDIR source=release/checks.sh
source "$SCRIPT_DIR/release/checks.sh"
# shellcheck source-path=SCRIPTDIR source=release/pr.sh
source "$SCRIPT_DIR/release/pr.sh"
# shellcheck source-path=SCRIPTDIR source=release/merge.sh
source "$SCRIPT_DIR/release/merge.sh"
# shellcheck source-path=SCRIPTDIR source=release/main_ci.sh
source "$SCRIPT_DIR/release/main_ci.sh"
# shellcheck source-path=SCRIPTDIR source=release/tags.sh
source "$SCRIPT_DIR/release/tags.sh"
# shellcheck source-path=SCRIPTDIR source=release/github_release.sh
source "$SCRIPT_DIR/release/github_release.sh"

main() {
  parse_args "$@"
  preflight
  prepare_release_branch
  push_release_branch
  open_release_pr
  poll_release_pr

  if [[ "$PR_MERGED" != "true" ]]; then
    confirm_merge
    merge_release_pr
  fi

  read_merge_commit
  wait_for_main
  tag_release
  create_github_release
}

# On one line so bash never reads past it from the file, which a checkout may
# have replaced.
# shellcheck disable=SC2317
{ main "$@"; exit; }
