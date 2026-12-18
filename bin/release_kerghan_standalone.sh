#!/bin/bash

# Publishes darthjee/kerghan-standalone to Docker Hub as multi-arch manifests
# (linux/amd64 + linux/arm64):
#
#   <CIRCLE_TAG>           online image (pulls the inner images on first boot)
#   <CIRCLE_TAG>-offline   offline image (inner images preloaded from tarballs)
#   latest / latest-offline  moved only after the offline smoke test passes
#
# The offline stage copies standalone/images/${TARGETARCH}/ into the image, so
# the inner images (kerghan, mysql, mysql-legacy, tent and the docker-cli log
# collector tarballs) are saved once per architecture before the build.
#
# Every external image comes from the root `images` file (the script runs from the
# repository root), as <repo>:<tag>@sha256:<index digest>. Each inner image is
# saved from the pinned index, re-tagged as plain <repo>:<tag> (what the offline
# image runs), and the release fails if a pinned image lacks the manifest of an
# architecture being saved.
#
# darthjee/kerghan is built by this repository, so it has no entry in `images`:
# the release-kerghan job (bin/release_kerghan.sh) writes the index digest it
# pushed to release/kerghan-digest (`kerghan=sha256:<digest>`), handed over
# through the CircleCI workspace. Without a valid digest the release stops before
# any docker command. The offline kerghan tarball is saved from
# darthjee/kerghan:<CIRCLE_TAG>@<digest> (re-tagged as the others), and both
# builds receive it as the KERGHAN_DIGEST build arg, which pins the inner image
# of the online variant.
#
# Each push records the multi-arch index digest it produced (buildx
# --metadata-file, `containerimage.digest`) into release/standalone-digests:
#
#   online=sha256:<index digest of <CIRCLE_TAG>>
#   offline=sha256:<index digest of <CIRCLE_TAG>-offline>
#
# The offline smoke test pulls and runs <CIRCLE_TAG>-offline by that digest, and
# the release-kerghan-assets job (bin/release_kerghan_assets.sh) stamps both digests
# into the staged client. The file is never committed (release/ is ignored).

set -euo pipefail

IMAGE=kerghan-standalone
PLATFORMS=linux/amd64,linux/arm64
ARCHES="amd64 arm64"
IMAGES_FILE=images
IMAGES_DIR=standalone/images
DOCKERFILE=dockerfiles/kerghan_standalone/Dockerfile
# Index digest of darthjee/kerghan:<tag>, written by the release-kerghan job.
KERGHAN_DIGEST_FILE=release/kerghan-digest
# Index digests of the pushed images, handed to the assets job.
DIGESTS_FILE=release/standalone-digests
DIGEST_PATTERN='^sha256:[0-9a-f]{64}$'
# Keys of IMAGES_FILE this release runs or ships.
# phpmyadmin is required but never saved: the offline variant does not bundle it.
REQUIRED_KEYS="tent mysql mysql-legacy docker-cli binfmt buildkit phpmyadmin"

# Prints the pinned reference of <key> in IMAGES_FILE, nothing when there is none.
function pinned_ref() {
  grep "^$1=" "$IMAGES_FILE" 2>/dev/null | sed -e "s/^$1=//" || true
}

# Empty when IMAGES_FILE has no such entry: rejected by require_pins.
TENT_IMAGE=$(pinned_ref tent)
MYSQL_IMAGE=$(pinned_ref mysql)
MYSQL_LEGACY_IMAGE=$(pinned_ref mysql-legacy)
# Log collector image.
LOGS_IMAGE=$(pinned_ref docker-cli)
# The privileged QEMU helper.
BINFMT_IMAGE=$(pinned_ref binfmt)
# The BuildKit daemon of the builder: privileged, builds and pushes the release.
BUILDKIT_IMAGE=$(pinned_ref buildkit)

# Reference parsing of <repo>:<tag>[@sha256:<digest>]. Assumes no registry host
# with a port in the image name.
function ref_repo() {
  local name=${1%%@*}
  echo "${name%:*}"
}

function ref_tag() {
  local name=${1%%@*}
  case $name in
    *:*) echo "${name##*:}" ;;
  esac
}

function ref_digest() {
  case $1 in
    *@*) echo "${1#*@}" ;;
  esac
}

function require_tag() {
  if [ -z "${CIRCLE_TAG:-}" ]; then
    echo "CIRCLE_TAG is empty: $IMAGE is only released on tag builds." >&2
    exit 1
  fi
}

# Fails unless every required key holds a digest pinned reference.
function require_pins() {
  local key
  local ref

  for key in $REQUIRED_KEYS; do
    ref=$(pinned_ref "$key")

    if [ -z "$ref" ]; then
      echo "The $IMAGES_FILE file has no $key= entry (or it is empty):" \
        "cannot select the image." >&2
      exit 1
    fi
    if [ -z "$(ref_tag "$ref")" ] \
      || ! ref_digest "$ref" | grep -qE '^sha256:[0-9a-f]{64}$'; then
      echo "The $key= entry of the $IMAGES_FILE file is not a" \
        "<repo>:<tag>@sha256:<digest> reference: $ref" >&2
      exit 1
    fi
  done
}

function setup_builder() {
  docker run --privileged --rm "$BINFMT_IMAGE" --install all
  # The default `docker` driver cannot push multi-platform images. The
  # docker-container driver's own default image is a floating tag: use the pin.
  docker buildx create --use --driver docker-container --driver-opt "image=$BUILDKIT_IMAGE"
}

function login() {
  echo "$DOCKER_HUB_PASSWORD" | docker login -u "$DOCKER_HUB_USERNAME" --password-stdin
}

# Prints the digest(s) of the linux/<arch> manifest(s) of <image>: the matching
# entries of an index / manifest list (variant ignored, so arm64/v8 matches and
# unknown/unknown attestations never do) or, for a single-platform manifest,
# its own digest (nothing when the optional third argument is `index-only`).
function platform_digest() {
  local arch=$1
  local image=$2
  local mode=${3:-}

  docker buildx imagetools inspect "$image" --format '{{json .Manifest}}' \
    | jq -r --arg a "$arch" --arg mode "$mode" '
        if .manifests
        then [.manifests[] | select(.platform.os == "linux" and .platform.architecture == $a) | .digest]
        elif $mode == "index-only"
        then []
        else [.digest]
        end | .[]'
}

# Fails unless <image> is a multi-arch index with a linux/<arch> manifest: a
# single-platform manifest names no platform, so it never counts. An image that
# cannot be inspected at all fails with the inspect error instead of this message.
function require_platform_manifest() {
  local arch=$1
  local image=$2
  local digests

  digests=$(platform_digest "$arch" "$image" index-only) || exit 1

  if ! echo "$digests" | grep -qE '^sha256:[0-9a-f]{64}$'; then
    echo "$image has no linux/$arch manifest;" \
      "every image shipped in the standalone distribution must be a multi-arch tag." >&2
    exit 1
  fi
}

# Pulls the linux/<arch> manifest of <image> by digest, re-tags it as the plain
# <repo>:<tag> of <image>, checks the local copy really is <arch> and saves it to
# standalone/images/<arch>/<name>.tar. A pinned <image> is inspected by its full
# reference, so the digest comes from the pinned index even if the tag has moved.
function save_image() {
  local arch=$1
  local image=$2
  local name=$3
  local digests
  local digest
  local actual
  local repo
  local local_ref

  repo=$(ref_repo "$image")
  local_ref="$repo:$(ref_tag "$image")"

  digests=$(platform_digest "$arch" "$image" | grep -E '^sha256:[0-9a-f]{64}$' || true)

  if [ -z "$digests" ]; then
    echo "$image has no linux/$arch manifest." >&2
    exit 1
  fi
  if [ "$(echo "$digests" | wc -l)" -gt 1 ]; then
    echo "$image has several linux/$arch manifests." >&2
    exit 1
  fi
  digest=$digests

  docker pull "$repo@$digest"
  docker tag "$repo@$digest" "$local_ref"

  actual=$(docker image inspect -f '{{.Architecture}}' "$local_ref")
  if [ "$actual" != "$arch" ]; then
    echo "$local_ref is $actual, expected $arch." >&2
    exit 1
  fi

  docker save "$local_ref" -o "$IMAGES_DIR/$arch/$name.tar"
}

# save_image for an image shipped inside the standalone distribution: the pinned
# reference must be a multi-arch index.
function save_shipped_image() {
  require_platform_manifest "$1" "$2"
  save_image "$@"
}

# One architecture at a time. Pulling by per-platform digest and re-tagging
# leaves a single-platform local image on both the classic and the containerd
# image store (where a plain `--platform` pull would add to a multi-platform
# image), so the architecture check and `docker save` are per-arch.
function save_images() {
  local version=$1
  local kerghan_digest=$2
  local arch

  for arch in $ARCHES; do
    rm -rf "${IMAGES_DIR:?}/$arch"
    mkdir -p "$IMAGES_DIR/$arch"

    save_shipped_image "$arch" "darthjee/kerghan:$version@$kerghan_digest" kerghan
    save_shipped_image "$arch" "$MYSQL_IMAGE" mysql
    # Exists only for the #469 migration (MySQL 9.3 to 8.4); remove it together
    # with the compose `mysql-legacy` service.
    save_shipped_image "$arch" "$MYSQL_LEGACY_IMAGE" mysql-legacy
    save_shipped_image "$arch" "$TENT_IMAGE" tent
    save_shipped_image "$arch" "$LOGS_IMAGE" docker-cli
  done
}

# Prints the `containerimage.digest` of a buildx metadata file (the pushed
# multi-arch index digest), failing unless it is a sha256 digest.
function metadata_digest() {
  local file=$1
  local digest

  digest=$(jq -r '."containerimage.digest" // empty' "$file" 2>/dev/null || true)

  if ! echo "$digest" | grep -qE "$DIGEST_PATTERN"; then
    echo "$file holds no valid containerimage.digest (got '$digest'):" \
      "cannot record the pushed index digest." >&2
    exit 1
  fi
  echo "$digest"
}

# write_digests <online digest> <offline digest> - writes DIGESTS_FILE.
function write_digests() {
  mkdir -p "$(dirname "$DIGESTS_FILE")"
  printf 'online=%s\noffline=%s\n' "$1" "$2" >"$DIGESTS_FILE"
}

# read_digest <key> [file] - prints the <key>= digest of <file> (DIGESTS_FILE by
# default), failing unless it is a single sha256 digest.
function read_digest() {
  local key=$1
  local file=${2:-$DIGESTS_FILE}
  local digest

  digest=$(sed -n "s/^$key=//p" "$file" 2>/dev/null || true)

  if ! [[ "$digest" =~ $DIGEST_PATTERN ]]; then
    echo "$file has no valid $key= digest (got '$digest')." >&2
    exit 1
  fi
  echo "$digest"
}

# Prints the index digest of darthjee/kerghan:<tag> recorded in
# KERGHAN_DIGEST_FILE, failing unless it is a sha256 digest.
function read_kerghan_digest() {
  # read_digest exits on failure: run it in a subshell to add the explanation.
  if ! (read_digest kerghan "$KERGHAN_DIGEST_FILE"); then
    echo "$KERGHAN_DIGEST_FILE is written by the release-kerghan job and handed" \
      "over through the CircleCI workspace: cannot pin darthjee/kerghan." >&2
    exit 1
  fi
}

function build_push() {
  local repo=$1
  local version=$2
  local kerghan_digest=$3
  local metadata
  local online
  local offline

  metadata=$(mktemp -d)

  docker buildx build --platform "$PLATFORMS" \
    -f "$DOCKERFILE" \
    --build-arg "KERGHAN_VERSION=$version" \
    --build-arg "KERGHAN_DIGEST=$kerghan_digest" \
    --target standalone \
    -t "$repo:$version" \
    --metadata-file "$metadata/online.json" \
    --push .
  online=$(metadata_digest "$metadata/online.json") || exit 1

  # Reuses the cached frontend and online layers from the build above.
  docker buildx build --platform "$PLATFORMS" \
    -f "$DOCKERFILE" \
    --build-arg "KERGHAN_VERSION=$version" \
    --build-arg "KERGHAN_DIGEST=$kerghan_digest" \
    --target standalone-offline \
    -t "$repo:$version-offline" \
    --metadata-file "$metadata/offline.json" \
    --push .
  offline=$(metadata_digest "$metadata/offline.json") || exit 1

  rm -rf "$metadata"
  write_digests "$online" "$offline"
}

# Smoke-tests the published offline image on this (amd64) machine, by the
# index digest build_push recorded.
function smoke() {
  local repo=$1
  local version=$2
  local digest
  local ref

  digest=$(read_digest offline) || exit 1
  ref="$repo:$version-offline@$digest"

  docker pull --platform linux/amd64 "$ref"

  IMAGE="$ref" \
    SKIP_BUILD=true \
    KERGHAN_VERSION="$version" \
    SMOKE_EXPECT_OFFLINE=true \
    standalone/scripts/smoke_test.sh
}

function promote() {
  local repo=$1
  local version=$2

  docker buildx imagetools create -t "$repo:latest" "$repo:$version"
  docker buildx imagetools create -t "$repo:latest-offline" "$repo:$version-offline"
}

function inspect() {
  local repo=$1
  local version=$2
  local tag
  local online
  local offline

  for tag in "$version" "$version-offline" latest latest-offline; do
    docker buildx imagetools inspect "$repo:$tag"
  done

  online=$(read_digest online) || exit 1
  offline=$(read_digest offline) || exit 1
  echo "Index digests ($DIGESTS_FILE):"
  echo "  $repo:$version  $online"
  echo "  $repo:$version-offline  $offline"
}

function release() {
  require_tag
  require_pins

  local version=$CIRCLE_TAG
  local repo="$DOCKER_ID_USER/$IMAGE"
  local kerghan_digest
  kerghan_digest=$(read_kerghan_digest) || exit 1

  setup_builder
  docker version
  docker info -f '{{.Driver}} {{json .DriverStatus}}' || true
  login

  save_images "$version" "$kerghan_digest"
  build_push "$repo" "$version" "$kerghan_digest"
  smoke "$repo" "$version"
  promote "$repo" "$version"
  inspect "$repo" "$version"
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
