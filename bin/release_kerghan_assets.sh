#!/bin/bash

# Publishes the kerghan client release assets to the GitHub release of
# <CIRCLE_TAG> on darthjee/kerghan:
#
#   kerghan          standalone/bin/kerghan, stamped with the image digests
#   install.sh       standalone/install.sh
#   config.example   standalone/config.example
#   SHA256SUMS       sha256sum of the three files above (bare basenames, so
#                    `sha256sum -c SHA256SUMS` works next to the downloads)
#
# The staged copy of the client (never standalone/bin/kerghan itself) gets its
# empty KERGHAN_IMAGE_DIGEST="" / KERGHAN_IMAGE_DIGEST_OFFLINE="" lines stamped
# with the multi-arch index digests of darthjee/kerghan-standalone:<CIRCLE_TAG>
# and :<CIRCLE_TAG>-offline, read from release/standalone-digests (written by
# bin/release_kerghan_standalone.sh in the release-kerghan-standalone job and
# handed over through the CircleCI workspace). SHA256SUMS covers the stamped
# client. A missing or malformed digest fails the release: an unstamped client
# is never shipped.
#
# The release is created when it does not exist yet; assets are uploaded with
# --clobber so a re-run replaces them. `gh` reads GITHUB_TOKEN directly.
#
# A release is never created as `latest`: the installer downloads from
# releases/latest/download/, so it is marked latest only after the upload, and
# only when CIRCLE_TAG is the highest X.Y.Z tag of origin. When the tags cannot
# be read, the job fails.

set -euo pipefail

REPO=darthjee/kerghan
CLI=standalone/bin/kerghan
INSTALLER=standalone/install.sh
CONFIG_EXAMPLE=standalone/config.example
ASSETS="kerghan install.sh config.example"
# Index digests of the pushed standalone images (online= / offline= lines).
DIGESTS_FILE=release/standalone-digests
DIGEST_PATTERN='^sha256:[0-9a-f]{64}$'

function require_tag() {
  if [ -z "${CIRCLE_TAG:-}" ]; then
    echo "CIRCLE_TAG is empty: release assets are only published on tag builds." >&2
    exit 1
  fi

  if [ -z "${GITHUB_TOKEN:-}" ]; then
    echo "GITHUB_TOKEN is empty: set it as a CircleCI project variable" \
      "(a token with contents: write on $REPO)." >&2
    exit 1
  fi
}

# Prints the KERGHAN_VERSION="..." value stamped in <file>.
function pinned_version() {
  local file=$1

  grep -E '^KERGHAN_VERSION="[0-9.]*"$' "$file" \
    | head -n 1 \
    | sed -E 's/^KERGHAN_VERSION="([0-9.]*)"$/\1/'
}

# Fails unless both the client and the installer pin CIRCLE_TAG, so a release
# never ships a client that runs another image version.
function check_pins() {
  local file
  local pinned

  for file in "$CLI" "$INSTALLER"; do
    if [ ! -f "$file" ]; then
      echo "$file is missing." >&2
      exit 1
    fi

    pinned=$(pinned_version "$file")
    if [ "$pinned" != "$CIRCLE_TAG" ]; then
      echo "$file pins KERGHAN_VERSION=\"$pinned\", expected \"$CIRCLE_TAG\"." >&2
      exit 1
    fi
  done
}

# read_digest <online|offline> - prints that digest of DIGESTS_FILE, failing
# unless the file holds exactly one such line with a sha256:<64 hex> value.
function read_digest() {
  local key=$1
  local count
  local digest

  if [ ! -f "$DIGESTS_FILE" ]; then
    echo "$DIGESTS_FILE is missing: the release-kerghan-standalone job" \
      "writes it and hands it over through the CircleCI workspace." >&2
    exit 1
  fi

  count=$(grep -c "^$key=" "$DIGESTS_FILE" || true)
  if [ "$count" != 1 ]; then
    echo "$DIGESTS_FILE must hold exactly one $key= line (found $count)." >&2
    exit 1
  fi

  digest=$(sed -n "s/^$key=//p" "$DIGESTS_FILE")
  if ! echo "$digest" | grep -qE "$DIGEST_PATTERN"; then
    echo "The $key= digest of $DIGESTS_FILE is not sha256:<64 hex>: '$digest'." >&2
    exit 1
  fi

  echo "$digest"
}

# Fails unless <file> holds each empty stamp line exactly once.
function check_stamp_lines() {
  local file=$1
  local line
  local count

  for line in 'KERGHAN_IMAGE_DIGEST=""' 'KERGHAN_IMAGE_DIGEST_OFFLINE=""'; do
    count=$(grep -cxF "$line" "$file" || true)
    if [ "$count" != 1 ]; then
      echo "$file must hold the line $line exactly once (found $count):" \
        "cannot stamp the image digests." >&2
      exit 1
    fi
  done
}

# stamp_digests <file> <online digest> <offline digest> - fills the empty stamp
# lines of <file> in place. Portable sed (GNU and BusyBox): written to a temp
# file, then copied back over <file> so its mode is kept.
function stamp_digests() {
  local file=$1
  local online=$2
  local offline=$3

  sed -e "s/^KERGHAN_IMAGE_DIGEST=\"\"\$/KERGHAN_IMAGE_DIGEST=\"$online\"/" \
    -e "s/^KERGHAN_IMAGE_DIGEST_OFFLINE=\"\"\$/KERGHAN_IMAGE_DIGEST_OFFLINE=\"$offline\"/" \
    "$file" > "$file.stamping"
  cat "$file.stamping" > "$file"
  rm -f "$file.stamping"
}

# Fails unless <file> carries both stamp lines exactly once, each with a
# well-formed digest.
function check_stamped() {
  local file=$1
  local key
  local count

  for key in KERGHAN_IMAGE_DIGEST KERGHAN_IMAGE_DIGEST_OFFLINE; do
    count=$(grep -cE "^$key=\"sha256:[0-9a-f]{64}\"\$" "$file" || true)
    if [ "$count" != 1 ] || [ "$(grep -c "^$key=" "$file" || true)" != 1 ]; then
      echo "$file does not carry a stamped $key=\"sha256:<64 hex>\" line:" \
        "refusing to ship an unstamped client." >&2
      exit 1
    fi
  done
}

# Copies the assets into <dir> under their release basenames, stamps the image
# digests into the staged client and writes SHA256SUMS there.
function stage() {
  local dir=$1
  local online
  local offline

  online=$(read_digest online) || exit 1
  offline=$(read_digest offline) || exit 1
  check_stamp_lines "$CLI"

  cp "$CLI" "$dir/kerghan"
  cp "$INSTALLER" "$dir/install.sh"
  cp "$CONFIG_EXAMPLE" "$dir/config.example"

  stamp_digests "$dir/kerghan" "$online" "$offline"
  check_stamped "$dir/kerghan"

  (
    cd "$dir"
    # shellcheck disable=SC2086
    sha256sum $ASSETS > SHA256SUMS
    sha256sum -c SHA256SUMS
  )
}

# Creates the release for CIRCLE_TAG unless it already exists. A release
# created concurrently (e.g. manually) between the view and the create is fine.
function ensure_release() {
  local output

  if gh release view "$CIRCLE_TAG" --repo "$REPO" > /dev/null 2>&1; then
    return
  fi

  if ! output=$(gh release create "$CIRCLE_TAG" \
    --repo "$REPO" \
    --verify-tag \
    --title "$CIRCLE_TAG" \
    --notes "kerghan $CIRCLE_TAG" \
    --latest=false 2>&1); then
    if echo "$output" | grep -qi "already exists"; then
      echo "Release $CIRCLE_TAG already exists, continuing."
      return
    fi

    echo "$output" >&2
    exit 1
  fi

  if [ -n "$output" ]; then
    echo "$output"
  fi
}

function upload() {
  local dir=$1

  (
    cd "$dir"
    # shellcheck disable=SC2086
    gh release upload "$CIRCLE_TAG" $ASSETS SHA256SUMS \
      --repo "$REPO" \
      --clobber
  )
}

# Succeeds when version <a> is higher than version <b> (both X.Y.Z), comparing
# each part as a number.
function version_greater() {
  local a1 a2 a3 b1 b2 b3

  IFS=. read -r a1 a2 a3 <<< "$1"
  IFS=. read -r b1 b2 b3 <<< "$2"

  if ((10#$a1 != 10#$b1)); then
    ((10#$a1 > 10#$b1))
  elif ((10#$a2 != 10#$b2)); then
    ((10#$a2 > 10#$b2))
  else
    ((10#$a3 > 10#$b3))
  fi
}

# Prints the highest X.Y.Z tag of origin, asked to the remote since the CI
# checkout may not hold every tag. Fails when the list cannot be read or holds
# no version tag.
function highest_remote_tag() {
  local refs
  local ref
  local tag
  local highest=""

  refs=$(git ls-remote --tags origin) || return 1

  while read -r _ ref; do
    tag=${ref#refs/tags/}
    tag=${tag%'^{}'}
    [[ "$tag" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || continue

    if [ -z "$highest" ] || version_greater "$tag" "$highest"; then
      highest=$tag
    fi
  done <<< "$refs"

  [ -n "$highest" ] || return 1
  echo "$highest"
}

# Marks the release of CIRCLE_TAG as latest, only when it is the highest
# version: an older tag must not take `latest` back.
function mark_latest() {
  local highest

  if ! highest=$(highest_remote_tag); then
    echo "Could not read the version tags of origin: $CIRCLE_TAG was not marked latest." >&2
    exit 1
  fi

  if [ "$highest" != "$CIRCLE_TAG" ]; then
    echo "$CIRCLE_TAG is not the highest version ($highest): not marked latest."
    return
  fi

  gh release edit "$CIRCLE_TAG" --repo "$REPO" --latest
}

function release() {
  require_tag
  check_pins

  local dir
  dir=$(mktemp -d)
  # shellcheck disable=SC2064
  trap "rm -rf '$dir'" EXIT

  stage "$dir"
  ensure_release
  upload "$dir"
  mark_latest
}

# Runs only when executed, not when sourced (the bats tests source it).
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  ACTION=${1:-}

  case $ACTION in
    "release") release ;;
    *)
      echo "Usage: $0 release"
      exit 1
      ;;
  esac
fi
