#!/usr/bin/env bash

set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
README="$ROOT/README.md"
FE_PACKAGE="$ROOT/frontend/package.json"
BE_PACKAGE="$ROOT/backend/package.json"
CLI="$ROOT/standalone/bin/kerghan"
INSTALLER="$ROOT/standalone/install.sh"
RENDER_DOCKERFILE="$ROOT/dockerfiles/production_kerghan/Dockerfile"

# replace_in_file <sed expression> <file> - in-place edit that works with BSD,
# GNU and BusyBox sed (`sed -i` differs between them). The result is copied back
# into the file, so its mode is kept.
replace_in_file() {
  local expression="$1"
  local file="$2"
  local tmp status=0

  tmp="$(mktemp "${TMPDIR:-/tmp}/bump_version.XXXXXX")"
  sed "$expression" "$file" >"$tmp" && cat "$tmp" >"$file" || status=$?
  rm -f "$tmp"

  return "$status"
}

# Extract current Next Release version from README
current_next=$(grep -oE '\*\*Next Release:\*\* \[[0-9]+\.[0-9]+\.[0-9]+' "$README" | grep -oE '[0-9]+\.[0-9]+\.[0-9]+')

if [ $# -ge 1 ]; then
  new_version="$1"
else
  new_version="$current_next"
fi

# Validate semver format
if ! echo "$new_version" | grep -qE '^[0-9]+\.[0-9]+\.[0-9]+$'; then
  echo "Error: version must be in X.Y.Z format" >&2
  exit 1
fi

# Compute next release (increment patch)
IFS='.' read -r major minor patch <<< "$new_version"
next_release="${major}.${minor}.$((patch + 1))"

echo "New version:  $new_version"
echo "Next release: $next_release"

# Update README Current Version line
replace_in_file \
  "s|\*\*Current Version:\*\* \[[0-9.]*\](https://github.com/darthjee/kerghan/releases/tag/[0-9.]*)|\*\*Current Version:\*\* [${new_version}](https://github.com/darthjee/kerghan/releases/tag/${new_version})|" \
  "$README"

# Update README Next Release line
replace_in_file \
  "s|\*\*Next Release:\*\* \[[0-9.]*\](https://github.com/darthjee/kerghan/compare/[0-9.]*\.\.\.main)|\*\*Next Release:\*\* [${next_release}](https://github.com/darthjee/kerghan/compare/${new_version}...main)|" \
  "$README"

# Update frontend/package.json version
replace_in_file \
  "s|\"version\": \"[0-9.]*\"|\"version\": \"${new_version}\"|" \
  "$FE_PACKAGE"

# Update backend/package.json version
replace_in_file \
  "s|\"version\": \"[0-9.]*\"|\"version\": \"${new_version}\"|" \
  "$BE_PACKAGE"

# Update the kerghan-standalone image version pinned in the client CLI
if [ -f "$CLI" ]; then
  replace_in_file \
    "s|^KERGHAN_VERSION=\"[0-9.]*\"|KERGHAN_VERSION=\"${new_version}\"|" \
    "$CLI"
fi

# Update the client version pinned in the installer, so latest/download/install.sh
# from release <v> installs client <v>
if [ -f "$INSTALLER" ]; then
  replace_in_file \
    "s|^KERGHAN_VERSION=\"[0-9.]*\"|KERGHAN_VERSION=\"${new_version}\"|" \
    "$INSTALLER"
fi

# Update the darthjee/kerghan image version Render deploys (the thin Render Dockerfile)
if [ -f "$RENDER_DOCKERFILE" ]; then
  replace_in_file \
    "s|^FROM darthjee/kerghan:[0-9.]*$|FROM darthjee/kerghan:${new_version}|" \
    "$RENDER_DOCKERFILE"
fi

echo "Done."
