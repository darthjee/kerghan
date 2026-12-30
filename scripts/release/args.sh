#!/usr/bin/env bash
#
# Usage and argument parsing of scripts/release.sh. Meant to be SOURCED.
#
# Sets VERSION (empty when omitted), ASSUME_YES and DRY_RUN, and defines
# VERSION_PATTERN, all read by the other sourced scripts.
# shellcheck disable=SC2034

VERSION=""
ASSUME_YES="false"
DRY_RUN="false"

# X.Y.Z, without leading zeros.
VERSION_PATTERN='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'

usage() {
  cat <<'USAGE'
Usage:
  scripts/release.sh X.Y.Z [--yes] [--dry-run]
  scripts/release.sh --yes|--dry-run
  scripts/release.sh --help

Releases Kerghan: version bump, PR, CI wait, squash merge, tag and GitHub
release. The script only pushes the tag: CircleCI deploys and publishes.
With no arguments it only prints this usage.

  X.Y.Z      version to release, higher than the latest tag. When omitted and
             a flag is given: the README "Next Release" on origin/main

Options:
  --yes      skip the merge and tag confirmations. This includes the tag, which
             deploys and publishes
  --dry-run  stop after the local commit: no push, PR, merge, tag or release
  --help     print this usage and exit

Exit codes: 1 general, 2 arguments, 3 CI failed, 4 conflicts,
5 cannot merge or timed out.
USAGE
}

# Prints <message> to stderr and exits with the argument error code.
argument_error() {
  printf '%s\n' "$1" >&2
  exit 2
}

# Parses the command line into the globals above. Exits 0 after printing the
# usage (no arguments, or --help), or 2 on the first invalid argument.
parse_args() {
  local arg has_version="false"

  if [[ $# -eq 0 ]]; then
    usage
    exit 0
  fi

  # --help wins over everything else, including invalid arguments.
  for arg in "$@"; do
    if [[ "$arg" == "--help" ]]; then
      usage
      exit 0
    fi
  done

  for arg in "$@"; do
    case "$arg" in
      --yes) ASSUME_YES="true" ;;
      --dry-run) DRY_RUN="true" ;;
      -*) argument_error "Unknown flag: $arg. See --help." ;;
      *)
        [[ "$has_version" == "false" ]] ||
          argument_error "Only one version can be given. See --help."
        [[ "$arg" =~ $VERSION_PATTERN ]] ||
          argument_error "Invalid version, expected X.Y.Z: $arg"
        VERSION="$arg"
        has_version="true"
        ;;
    esac
  done
}
