#!/bin/bash

# Publishes the production image darthjee/kerghan to Docker Hub as a
# multi-arch manifest (linux/amd64 + linux/arm64), tagged <CIRCLE_TAG> and latest.
#
# The push records the multi-arch index digest it produced (buildx
# --metadata-file, `containerimage.digest`) into release/kerghan-digest:
#
#   kerghan=sha256:<index digest of darthjee/kerghan:<CIRCLE_TAG>>
#
# The build-and-release job (scripts/deploy.sh) deploys that digest to Render, and
# the release-kerghan-standalone job (bin/release_kerghan_standalone.sh) pins the
# inner image of the standalone distribution to it. The file is never committed
# (release/ is ignored).

set -euo pipefail

IMAGE=kerghan
BASE_IMAGE=production_kerghan-base
PLATFORMS=linux/amd64,linux/arm64
# Index digest of the pushed image, handed to the standalone release job.
DIGEST_FILE=release/kerghan-digest
DIGEST_PATTERN='^sha256:[0-9a-f]{64}$'

function require_tag() {
  if [ -z "${CIRCLE_TAG:-}" ]; then
    echo "CIRCLE_TAG is empty: $IMAGE is only released on tag builds." >&2
    exit 1
  fi
}

function base_version() {
  local version
  version=$(cat version | grep "^${BASE_IMAGE}=" | sed -e "s/${BASE_IMAGE}=//g")

  if [ -z "$version" ]; then
    echo "No ${BASE_IMAGE} entry found in the version file." >&2
    exit 1
  fi

  echo "$version"
}

# The pinned reference of <key> in the root `images` file. Both images selected
# here run privileged, so anything but <repo>:<tag>@sha256:<digest> is refused.
function pinned_image() {
  local key=$1
  local shape='^[a-z0-9._/-]+:[A-Za-z0-9_][A-Za-z0-9_.-]*@sha256:[0-9a-f]{64}$'
  local value
  value=$(grep "^${key}=" images | sed -e "s/^${key}=//" || true)

  if [ -z "$value" ]; then
    echo "No ${key} entry found in the images file." >&2
    exit 1
  fi
  if ! [[ "$value" =~ $shape ]]; then
    echo "The ${key} entry of the images file is not a" \
      "<repo>:<tag>@sha256:<digest> reference: $value" >&2
    exit 1
  fi

  echo "$value"
}

function setup_builder() {
  local binfmt buildkit
  binfmt=$(pinned_image binfmt)
  buildkit=$(pinned_image buildkit)

  docker run --privileged --rm "$binfmt" --install all
  # The default `docker` driver cannot push multi-platform images. The
  # docker-container driver runs BuildKit privileged to build and push the
  # release, so its image is pinned too (the driver's default tag floats).
  docker buildx create --use --driver docker-container --driver-opt "image=$buildkit"
}

function login() {
  echo "$DOCKER_HUB_PASSWORD" | docker login -u "$DOCKER_HUB_USERNAME" --password-stdin
}

# Prints the `containerimage.digest` of a buildx metadata file (the pushed
# multi-arch index digest), failing unless it is a sha256 digest.
function metadata_digest() {
  local file=$1
  local digest

  digest=$(jq -r '."containerimage.digest" // empty' "$file" 2>/dev/null || true)

  if ! [[ "$digest" =~ $DIGEST_PATTERN ]]; then
    echo "$file holds no valid containerimage.digest (got '$digest'):" \
      "cannot record the pushed index digest." >&2
    exit 1
  fi
  echo "$digest"
}

# write_digest <index digest> - writes DIGEST_FILE.
function write_digest() {
  mkdir -p "$(dirname "$DIGEST_FILE")"
  printf 'kerghan=%s\n' "$1" >"$DIGEST_FILE"
}

function release() {
  require_tag

  local version
  version=$(base_version)
  local repo="$DOCKER_ID_USER/$IMAGE"

  setup_builder
  login

  local metadata digest
  metadata=$(mktemp -d)

  docker buildx build --platform "$PLATFORMS" \
    -f dockerfiles/release_kerghan/Dockerfile \
    --build-arg "BASE_VERSION=$version" \
    -t "$repo:$CIRCLE_TAG" \
    -t "$repo:latest" \
    --metadata-file "$metadata/kerghan.json" \
    --push .
  digest=$(metadata_digest "$metadata/kerghan.json") || exit 1
  rm -rf "$metadata"
  write_digest "$digest"

  docker buildx imagetools inspect "$repo:$CIRCLE_TAG"
  echo "Index digest ($DIGEST_FILE):"
  echo "  $repo:$CIRCLE_TAG  $digest"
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
