#!/usr/bin/env bash
# Owns the Tent version: darthjee/tent and darthjee/tent-test always move
# together. The source of truth is the root `images` file (the `tent` and
# `tent-test` keys); scripts/bump_image.sh writes it and syncs every copy.
#
# Usage: scripts/bump_tent.sh <X.Y.Z>  pin both images at <X.Y.Z>, all or nothing (needs docker)
#        scripts/bump_tent.sh --check  offline, same as scripts/bump_image.sh --check
#
# ROOT overrides the repository root (used by the bats suite).

set -euo pipefail

VERSION_RE='^[0-9]+\.[0-9]+\.[0-9]+$'
BUMP_IMAGE="$(dirname "$0")/bump_image.sh"

usage() {
  echo "Usage: $0 <X.Y.Z> | --check" >&2
}

format_error() {
  echo "Error: version must be in X.Y.Z format" >&2
  usage
  exit 1
}

[ $# -eq 1 ] || format_error

if [ "$1" = "--check" ]; then
  exec bash "$BUMP_IMAGE" --check
fi

[[ "$1" =~ $VERSION_RE ]] || format_error

echo "Tent version: $1"
exec bash "$BUMP_IMAGE" tent,tent-test "$1"
