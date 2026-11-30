#!/usr/bin/env bats
# bin/release_kerghan.sh: the privileged images of the release (the QEMU helper
# and the BuildKit daemon of the builder) come digest pinned from `images`.
# docker is stubbed: no test touches the network.

bats_require_minimum_version 1.5.0
# Reuses teardown (removes TEST_ROOT) and the assert_ / refute_ helpers.
load helpers/setup

RELEASE_SCRIPT="$BATS_TEST_DIRNAME/../../bin/release_kerghan.sh"
PIN_BINFMT=tonistiigi/binfmt:qemu-v9.9.9-1@sha256:7777777777777777777777777777777777777777777777777777777777777777
PIN_BUILDKIT=moby/buildkit:v9.9.9@sha256:6666666666666666666666666666666666666666666666666666666666666666

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/release-kerghan-test.XXXXXX")"
  STUB_BIN="$TEST_ROOT/bin"
  mkdir -p "$STUB_BIN"
  cp "$BATS_TEST_DIRNAME/stubs/docker" "$STUB_BIN/"
  chmod +x "$STUB_BIN"/*
  export PATH="$STUB_BIN:$PATH"
  export STUB_LOG="$TEST_ROOT/stub.log"
  : >"$STUB_LOG"
  export STUB_MANIFESTS_DIR="$TEST_ROOT"
  echo '{}' >"$TEST_ROOT/someone_kerghan_1.2.3.json"
  REPO="$TEST_ROOT/repo"
  mkdir -p "$REPO"
  echo 'production_kerghan-base=0.0.1' >"$REPO/version"
}

# release_with <images line...> - runs `release` from a repository holding those
# `images` lines.
release_with() {
  printf '%s\n' "$@" >"$REPO/images"
  run env CIRCLE_TAG=1.2.3 DOCKER_ID_USER=someone DOCKER_HUB_USERNAME=user \
    DOCKER_HUB_PASSWORD=secret bash -c 'cd "$1" && bash "$2" release' _ "$REPO" "$RELEASE_SCRIPT"
}

@test "release runs the pinned binfmt image and builds with the pinned BuildKit image" {
  release_with "binfmt=$PIN_BINFMT" "buildkit=$PIN_BUILDKIT"
  [ "$status" -eq 0 ]
  assert_logged "docker run --privileged --rm $PIN_BINFMT --install all"
  assert_logged "docker buildx create --use --driver docker-container --driver-opt image=$PIN_BUILDKIT"
  [ "$(grep -c '^docker buildx create' "$STUB_LOG")" -eq 1 ]
}

@test "a missing or empty privileged pin aborts before any docker call" {
  release_with "buildkit=$PIN_BUILDKIT"
  [ "$status" -eq 1 ]
  assert_output_contains "No binfmt entry found in the images file."
  release_with "binfmt=$PIN_BINFMT"
  [ "$status" -eq 1 ]
  assert_output_contains "No buildkit entry found in the images file."
  release_with "binfmt=$PIN_BINFMT" "buildkit="
  [ "$status" -eq 1 ]
  assert_output_contains "No buildkit entry found in the images file."
  refute_logged_prefix "docker"
}

@test "a privileged pin that is not repo:tag@sha256:<64 hex> aborts before any docker call" {
  local bad

  for bad in moby/buildkit:v9.9.9 "moby/buildkit@${PIN_BUILDKIT#*@}" \
    moby/buildkit:v9.9.9@sha256:abc "$PIN_BUILDKIT trailing"; do
    release_with "binfmt=$PIN_BINFMT" "buildkit=$bad"
    [ "$status" -eq 1 ]
    assert_output_contains "buildkit entry of the images file is not a <repo>:<tag>@sha256:<digest> reference"
  done
  release_with "binfmt=${PIN_BINFMT%@*}" "buildkit=$PIN_BUILDKIT"
  [ "$status" -eq 1 ]
  assert_output_contains "binfmt entry of the images file is not a"
  refute_logged_prefix "docker"
}

@test "a duplicated privileged pin aborts before any docker call" {
  release_with "binfmt=$PIN_BINFMT" "buildkit=$PIN_BUILDKIT" "buildkit=$PIN_BUILDKIT"
  [ "$status" -eq 1 ]
  refute_logged_prefix "docker"
}
