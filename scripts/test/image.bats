#!/usr/bin/env bats
# bin/image.sh: the images it runs privileged or builds on come digest pinned
# from `images`. docker is stubbed: no test touches the network.

bats_require_minimum_version 1.5.0
# Reuses teardown (removes TEST_ROOT) and the assert_ / refute_ helpers.
load helpers/setup

IMAGE_SCRIPT="$BATS_TEST_DIRNAME/../../bin/image.sh"
D=sha256:7777777777777777777777777777777777777777777777777777777777777777
PIN_BINFMT=tonistiigi/binfmt:qemu-v9.9.9-1@$D

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/image-test.XXXXXX")"
  STUB_BIN="$TEST_ROOT/bin"
  mkdir -p "$STUB_BIN"
  cp "$BATS_TEST_DIRNAME/stubs/docker" "$STUB_BIN/"
  chmod +x "$STUB_BIN"/*
  export PATH="$STUB_BIN:$PATH"
  export STUB_LOG="$TEST_ROOT/stub.log"
  : >"$STUB_LOG"
  REPO="$TEST_ROOT/repo"
  mkdir -p "$REPO"
  echo 'kerghan-base=0.0.1' >"$REPO/version"
}

# image_sh <action> <images line...> - runs bin/image.sh <action> kerghan-base,
# with the guards bypassed, from a repository holding those `images` lines.
image_sh() {
  local action=$1

  shift
  printf '%s\n' "$@" >"$REPO/images"
  run env FORCE_IMAGE_BUILD=1 DOCKER_ID_USER=someone \
    bash -c 'cd "$1" && bash "$2" "$3" kerghan-base' _ "$REPO" "$IMAGE_SCRIPT" "$action"
}

@test "qemu runs the pinned binfmt image" {
  image_sh qemu "binfmt=$PIN_BINFMT"
  [ "$status" -eq 0 ]
  assert_logged "docker run --privileged --rm $PIN_BINFMT --install all"
}

@test "qemu refuses a binfmt pin that is not repo:tag@sha256:<64 hex>, running nothing" {
  local bad

  for bad in tonistiigi/binfmt tonistiigi/binfmt:qemu-v9.9.9-1 "tonistiigi/binfmt@$D" \
    tonistiigi/binfmt:qemu-v9.9.9-1@sha256:abc "$PIN_BINFMT trailing"; do
    image_sh qemu "binfmt=$bad"
    [ "$status" -eq 1 ]
    assert_output_contains "binfmt= entry of the images file is not a <repo>:<tag>@sha256:<digest> reference"
  done
  image_sh qemu "other=$PIN_BINFMT"
  [ "$status" -eq 1 ]
  assert_output_contains "No binfmt= entry in the images file."
  refute_logged_prefix "docker"
}

@test "build refuses a parent image pin without a digest, running nothing" {
  image_sh build "scripts=darthjee/scripts:9.9.9@$D" "node=darthjee/node:9.9.9" \
    "circleci-node=darthjee/circleci_node:9.9.9@$D"
  [ "$status" -eq 1 ]
  assert_output_contains "node= entry of the images file is not a"
  refute_logged_prefix "docker"
}
