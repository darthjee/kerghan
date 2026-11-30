#!/bin/bash

PLATFORM=${PLATFORM:-linux/amd64}

function image_version() {
  local image=$1
  cat version | grep "^${image}=" | sed -e "s/${image}=//g"
}

# The pinned reference (repo:tag@sha256:digest) of an external image, read from
# the root `images` file. Any other shape is refused: these images are built on,
# or run privileged.
function pinned_image() {
  local key=$1
  local shape='^[a-z0-9._/-]+:[A-Za-z0-9_][A-Za-z0-9_.-]*@sha256:[0-9a-f]{64}$'
  local value
  value=$(grep "^${key}=" images | sed -e "s/^${key}=//")

  if [ -z "$value" ]; then
    echo "No ${key}= entry in the images file." >&2
    exit 1
  fi
  if ! [[ "$value" =~ $shape ]]; then
    echo "The ${key}= entry of the images file is not a" \
      "<repo>:<tag>@sha256:<digest> reference: $value" >&2
    exit 1
  fi

  echo "$value"
}

# Fills the BUILD_ARGS array with the --build-arg set for the given image.
# The darthjee/scripts and darthjee/node (or darthjee/circleci_node) pins are
# NOT defined here: they are the scripts, node and circleci-node keys of the root
# `images` file.
function build_args() {
  local image=$1

  local node_user=node
  local node_home=/home/node
  local node_yarn_cache=/usr/local/share/.cache/yarn/v6

  local scripts_image node_image circleci_node_image
  scripts_image=$(pinned_image scripts) || exit 1
  node_image=$(pinned_image node) || exit 1
  circleci_node_image=$(pinned_image circleci-node) || exit 1

  BUILD_ARGS=()

  case "$image" in
    "kerghan-base")
      BUILD_ARGS=(
        --build-arg "SCRIPTS_IMAGE=$scripts_image"
        --build-arg "NODE_IMAGE=$node_image"
        --build-arg "USER_NAME=$node_user"
        --build-arg "BUILDER_USER=root"
        --build-arg "HOME_DIR=$node_home"
        --build-arg "APP_DIR=$node_home/app"
        --build-arg "SOURCE_DIR=backend"
        --build-arg "YARN_CACHE_DIR=$node_yarn_cache"
        --build-arg "RSYNC_VERSION=3.2.7-1+deb12u6"
      )
      ;;
    "vite_kerghan-base")
      BUILD_ARGS=(
        --build-arg "SCRIPTS_IMAGE=$scripts_image"
        --build-arg "NODE_IMAGE=$node_image"
        --build-arg "USER_NAME=$node_user"
        --build-arg "BUILDER_USER=root"
        --build-arg "HOME_DIR=$node_home"
        --build-arg "APP_DIR=$node_home/app"
        --build-arg "SOURCE_DIR=frontend"
        --build-arg "YARN_CACHE_DIR=$node_yarn_cache"
        --build-arg "RSYNC_VERSION=3.2.7-1+deb12u6"
      )
      ;;
    "production_kerghan-base")
      BUILD_ARGS=(
        --build-arg "SCRIPTS_IMAGE=$scripts_image"
        --build-arg "NODE_IMAGE=$node_image"
        --build-arg "USER_NAME=$node_user"
        --build-arg "BUILDER_USER=$node_user"
        --build-arg "HOME_DIR=$node_home"
        --build-arg "APP_DIR=$node_home/app"
        --build-arg "SOURCE_DIR=backend"
        --build-arg "YARN_CACHE_DIR=$node_yarn_cache"
        --build-arg "RSYNC_VERSION="
      )
      ;;
    "circleci_kerghan-base")
      BUILD_ARGS=(
        --build-arg "SCRIPTS_IMAGE=$scripts_image"
        --build-arg "NODE_IMAGE=$circleci_node_image"
        --build-arg "USER_NAME=circleci"
        --build-arg "BUILDER_USER=root"
        --build-arg "HOME_DIR=/home/circleci"
        --build-arg "APP_DIR=/home/circleci/project"
        --build-arg "SOURCE_DIR=backend"
        --build-arg "YARN_CACHE_DIR=/home/circleci/.cache/yarn/v6"
        --build-arg "RSYNC_VERSION=3.2.7-1ubuntu1.5"
      )
      ;;
    *)
      echo "Unknown image: '${image}'." >&2
      echo "Known images: kerghan-base, vite_kerghan-base, production_kerghan-base, circleci_kerghan-base" >&2
      exit 1
      ;;
  esac
}

function skip_if_not_tag() {
  if [ -n "$FORCE_IMAGE_BUILD" ]; then
    echo "FORCE_IMAGE_BUILD set, bypassing tag guard."
    return 0
  fi

  if [ -z "$CIRCLE_TAG" ]; then
    echo "Not a tag build, skipping."
    exit 0
  fi
}

function skip_if_unchanged() {
  local image=$1

  if [ -n "$FORCE_IMAGE_BUILD" ]; then
    echo "FORCE_IMAGE_BUILD set, bypassing unchanged guard."
    return 0
  fi

  local prev_tag
  prev_tag=$(git tag --sort=-creatordate | awk 'NR==2{print; exit}')

  if [ -z "$prev_tag" ]; then
    echo "No previous tag found, proceeding with release of ${image}."
    return 0
  fi

  # All images share dockerfiles/base/Dockerfile, their per-image args live in
  # this script and their parent images in `images`, so a change to any of them
  # rebuilds every image.
  if git diff --quiet "$prev_tag"..HEAD -- dockerfiles/base/ bin/image.sh \
    && ! base_pins_changed "$prev_tag"; then
    echo "No changes in dockerfiles/base/, bin/image.sh or the base image pins" \
      "since ${prev_tag}, skipping ${image}."
    exit 0
  fi
}

# Whether the `images` pins the base images are built from differ from the ones
# of <tag> (circleci-node has no copy in dockerfiles/base/ to reveal a bump).
function base_pins_changed() {
  local tag=$1
  local keys='^(scripts|node|circleci-node)='

  [ "$(git show "$tag:images" 2>/dev/null | grep -E "$keys")" != "$(grep -E "$keys" images)" ]
}

function setup_qemu() {
  local image=$1

  skip_if_not_tag

  skip_if_unchanged "$image"

  local binfmt_image
  binfmt_image=$(pinned_image binfmt) || exit 1

  docker run --privileged --rm "$binfmt_image" --install all
}

function build() {
  local image=$1
  local arch=$2
  local version
  version=$(image_version "$image")

  local platform tag_suffix
  if [ -n "$arch" ]; then
    platform="linux/$arch"
    tag_suffix="-$arch"
  else
    platform="$PLATFORM"
    tag_suffix=""
  fi

  build_args "$image"

  local latest_tag="$DOCKER_ID_USER/$image:latest${tag_suffix}"
  local cached_tag="$DOCKER_ID_USER/$image:cached${tag_suffix}"
  local version_tag="$DOCKER_ID_USER/$image:${version}${tag_suffix}"

  docker tag "$latest_tag" "$cached_tag" 2>/dev/null || true
  docker rmi "$latest_tag" 2>/dev/null || true
  docker build --platform "$platform" \
    -f dockerfiles/base/Dockerfile --target "$image" \
    "${BUILD_ARGS[@]}" . \
    -t "$latest_tag"
  docker tag "$latest_tag" "$version_tag"
  if docker images | grep -q "$cached_tag"; then
    docker rmi "$cached_tag"
  fi
}

function push() {
  local image=$1
  local arch=$2
  local version tag_suffix
  version=$(image_version "$image")
  [ -n "$arch" ] && tag_suffix="-$arch" || tag_suffix=""

  skip_if_not_tag

  skip_if_unchanged "$image"

  echo "$DOCKER_HUB_PASSWORD" | docker login -u "$DOCKER_HUB_USERNAME" --password-stdin

  build "$image" "$arch"
  docker push "$DOCKER_ID_USER/$image:latest${tag_suffix}"
  docker push "$DOCKER_ID_USER/$image:${version}${tag_suffix}"
}

ACTION=$1
IMAGE_NAME=$2
ARCH=${3:-}

case $ACTION in
  "build") build "$IMAGE_NAME" "$ARCH" ;;
  "push")  push "$IMAGE_NAME" "$ARCH" ;;
  "qemu")  setup_qemu "$IMAGE_NAME" ;;
  *)
    echo "Usage: $0 <action> <image_name> [arch]"
    echo "Actions: build, push, qemu"
    exit 1
    ;;
esac
