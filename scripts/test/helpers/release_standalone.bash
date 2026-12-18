# Harness for bin/release_kerghan_standalone.sh: a fixture repository holding an
# `images` file, the docker stub first on PATH and the script sourced from that
# directory (it runs nothing when sourced).
# shellcheck disable=SC2034,SC2154 # variables used by the .bats files

RELEASE_SCRIPT="$BATS_TEST_DIRNAME/../../bin/release_kerghan_standalone.sh"

# Index digests of the fixtures answering the pinned references.
PIN_TENT=darthjee/tent:9.9.9@sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
PIN_MYSQL=mysql:8.4.11@sha256:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee
PIN_MYSQL_LEGACY=mysql:9.3.0@sha256:9999999999999999999999999999999999999999999999999999999999999999
PIN_DOCKER_CLI=docker:27.5.1-cli@sha256:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc
PIN_BINFMT=tonistiigi/binfmt:qemu-v9.9.9-1@sha256:7777777777777777777777777777777777777777777777777777777777777777
PIN_BUILDKIT=moby/buildkit:v9.9.9@sha256:6666666666666666666666666666666666666666666666666666666666666666
PIN_PHPMYADMIN=phpmyadmin:9.9.9@sha256:5555555555555555555555555555555555555555555555555555555555555555

# images_lines - the pins file of the fixture repository.
images_lines() {
  printf '%s\n' \
    "tent=$PIN_TENT" \
    "tent-test=darthjee/tent-test:9.9.9@sha256:8888888888888888888888888888888888888888888888888888888888888888" \
    "mysql=$PIN_MYSQL" \
    "mysql-legacy=$PIN_MYSQL_LEGACY" \
    "docker-cli=$PIN_DOCKER_CLI" \
    "binfmt=$PIN_BINFMT" \
    "buildkit=$PIN_BUILDKIT" \
    "phpmyadmin=$PIN_PHPMYADMIN"
}

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/release-test.XXXXXX")"
  STUB_BIN="$TEST_ROOT/bin"
  mkdir -p "$STUB_BIN"
  cp "$BATS_TEST_DIRNAME/stubs/docker" "$STUB_BIN/"
  chmod +x "$STUB_BIN"/*
  export PATH="$STUB_BIN:$PATH"
  export STUB_LOG="$TEST_ROOT/stub.log"
  : >"$STUB_LOG"
  export STUB_MANIFESTS_DIR="$BATS_TEST_DIRNAME/fixtures"
  unset STUB_ARCH STUB_DIGEST_ONLINE STUB_DIGEST_OFFLINE
  REPO="$TEST_ROOT/repo"
  mkdir -p "$REPO"
  images_lines >"$REPO/images"
  cd "$REPO" || return 1
  # shellcheck disable=SC1090
  source "$RELEASE_SCRIPT"
  IMAGES_DIR="$TEST_ROOT/images"
  mkdir -p "$IMAGES_DIR/amd64" "$IMAGES_DIR/arm64"
}

teardown() {
  cd "$BATS_TEST_DIRNAME" || return 1
  rm -rf "$TEST_ROOT"
}

assert_logged() {
  if ! grep -qxF -- "$1" "$STUB_LOG"; then
    echo "expected stub call: $1" >&2
    cat "$STUB_LOG" >&2
    return 1
  fi
}

# refute_logged_prefix <prefix> - no STUB_LOG line starts with <prefix>.
refute_logged_prefix() {
  if grep -q "^$1" "$STUB_LOG"; then
    echo "unexpected stub call with prefix: $1" >&2
    cat "$STUB_LOG" >&2
    return 1
  fi
}
