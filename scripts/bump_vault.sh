#!/usr/bin/env bash
# Bumps the Vault version pinned across the standalone distribution.
# Usage: scripts/bump_vault.sh <X.Y.Z>
#
# The image pin (the `vault` key of the root `images` file and every copy of it)
# is owned by scripts/bump_image.sh, which needs docker. This script adds what is
# not an image reference: VAULT_VERSION and the Vault installer URLs.
#
# ROOT overrides the repository root (used by the bats suite).

set -euo pipefail

if [ $# -ne 1 ]; then
  echo "Usage: $0 <X.Y.Z>" >&2
  exit 1
fi

new_version="$1"

if ! [[ "$new_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Error: version must be in X.Y.Z format" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="${ROOT:-$(dirname "$SCRIPT_DIR")}"
export ROOT
V='[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*'

# replace <file> <sed-expression>: edits in place (through a temp file, as BSD and
# GNU sed disagree on -i, keeping the file's mode) when the file exists
replace() {
  if [ -f "$1" ]; then
    cp -p "$1" "$1.bump_vault.tmp"
    sed "$2" "$1" >"$1.bump_vault.tmp"
    mv "$1.bump_vault.tmp" "$1"
  else
    echo "Warning: $1 not found, skipped" >&2
  fi
}

echo "Vault version: $new_version"

# Image pin first: it fails, writing nothing, on a tag that cannot be pinned.
bash "$SCRIPT_DIR/bump_image.sh" vault "$new_version"

# Vault CLI version the installer downloads (must match the image tag)
replace "$ROOT/standalone/install.sh" \
  "s|^VAULT_VERSION=\"${V}\"|VAULT_VERSION=\"${new_version}\"|"

# Installer tests
replace "$ROOT/standalone/test/install.bats" \
  "s|darthjee/vault/${V}/|darthjee/vault/${new_version}/|; s|VAULT_VERSION=${V}|VAULT_VERSION=${new_version}|g"

# Docs
replace "$ROOT/docs/agents/external/vault.md" \
  "s|^\*\*Vault version:\*\* ${V}|**Vault version:** ${new_version}|"
replace "$ROOT/docs/agents/standalone/install.md" \
  "s|VAULT_VERSION=\"${V}\"|VAULT_VERSION=\"${new_version}\"|"
replace "$ROOT/docs/agents/standalone/release-and-caveats.md" \
  "s#^\(| \`darthjee/vault\` (base) | \`\)${V}#\1${new_version}#"

echo "Done."
