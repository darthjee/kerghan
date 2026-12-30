#!/usr/bin/env bash
#
# bump_version.sh - write a release version into every file that pins it. Run it
# with no arguments for the usage.
#
# Every file is checked for the line to rewrite before any of them is written.

set -euo pipefail

usage() {
  cat <<'USAGE'
Usage:
  scripts/bump_version.sh X.Y.Z

Writes X.Y.Z as the Current Version (and X.Y.Z+1 as the Next Release) into every
file that pins the version. Changes nothing when one of them lacks its expected
line. Running it again with the same version changes nothing more.
USAGE
}

if [ $# -eq 0 ]; then
  usage
  exit 0
fi

new_version="$1"

# Validate semver format
if ! [[ "$new_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Error: version must be in X.Y.Z format" >&2
  exit 1
fi

ROOT="$(git rev-parse --show-toplevel)"
README="$ROOT/README.md"
FE_PACKAGE="$ROOT/frontend/package.json"
BE_PACKAGE="$ROOT/backend/package.json"
CLI="$ROOT/standalone/bin/kerghan"
INSTALLER="$ROOT/standalone/install.sh"
RENDER_DOCKERFILE="$ROOT/dockerfiles/production_kerghan/Dockerfile"

# check_line <file> <pattern> <replacement> - reports a file without a line
# matching <pattern>, and remembers it in `missing`.
check_line() {
  local file="$1"
  local pattern="$2"

  if ! grep -q -- "$pattern" "$file"; then
    echo "Error: ${file#"$ROOT"/} has no line matching: $pattern" >&2
    missing="true"
  fi
}

# replace_in_file <file> <pattern> <replacement> - in-place edit that works with
# BSD, GNU and BusyBox sed (`sed -i` differs between them). The result is copied
# back into the file, so its mode is kept.
replace_in_file() {
  local file="$1"
  local pattern="$2"
  local replacement="$3"
  local tmp status=0

  tmp="$(mktemp "${TMPDIR:-/tmp}/bump_version.XXXXXX")"
  sed "s|$pattern|$replacement|" "$file" >"$tmp" && cat "$tmp" >"$file" || status=$?
  rm -f "$tmp"

  return "$status"
}

# each_edit <action> - runs `<action> <file> <pattern> <replacement>` for every
# line to rewrite. Patterns are basic regular expressions, without `|`.
each_edit() {
  local action="$1"
  local url="https://github.com/darthjee/kerghan"

  # README Current Version and Next Release lines
  "$action" "$README" \
    "\*\*Current Version:\*\* \[[0-9.]*\](${url}/releases/tag/[0-9.]*)" \
    "**Current Version:** [${new_version}](${url}/releases/tag/${new_version})"
  "$action" "$README" \
    "\*\*Next Release:\*\* \[[0-9.]*\](${url}/compare/[0-9.]*\.\.\.main)" \
    "**Next Release:** [${next_release}](${url}/compare/${new_version}...main)"

  # frontend/package.json and backend/package.json versions
  "$action" "$FE_PACKAGE" '"version": "[0-9.]*"' "\"version\": \"${new_version}\""
  "$action" "$BE_PACKAGE" '"version": "[0-9.]*"' "\"version\": \"${new_version}\""

  # The kerghan-standalone image version pinned in the client CLI
  if [ -f "$CLI" ]; then
    "$action" "$CLI" '^KERGHAN_VERSION="[0-9.]*"' "KERGHAN_VERSION=\"${new_version}\""
  fi

  # The client version pinned in the installer, so latest/download/install.sh
  # from release <v> installs client <v>
  if [ -f "$INSTALLER" ]; then
    "$action" "$INSTALLER" '^KERGHAN_VERSION="[0-9.]*"' "KERGHAN_VERSION=\"${new_version}\""
  fi

  # The darthjee/kerghan image version Render deploys (the thin Render Dockerfile)
  if [ -f "$RENDER_DOCKERFILE" ]; then
    "$action" "$RENDER_DOCKERFILE" \
      '^FROM darthjee/kerghan:[0-9.]*$' "FROM darthjee/kerghan:${new_version}"
  fi
}

# Compute next release (increment patch)
IFS='.' read -r major minor patch <<< "$new_version"
next_release="${major}.${minor}.$((patch + 1))"

missing="false"
each_edit check_line
if [ "$missing" = "true" ]; then
  echo "Nothing was changed." >&2
  exit 1
fi

echo "New version:  $new_version"
echo "Next release: $next_release"

each_edit replace_in_file

echo "Done."
