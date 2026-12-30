#!/usr/bin/env bash
# Harness of release.bats: a fixture repository with a local bare `origin`
# (real git, not the git stub), and gh and sleep stubs first on PATH.
# shellcheck disable=SC2034,SC2154 # variables used by the .bats file

load helpers/setup

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/release-test.XXXXXX")"
  STUB_BIN="$TEST_ROOT/bin"
  ORIGIN="$TEST_ROOT/origin.git"
  WORK="$TEST_ROOT/work"
  export GH_STUB_DIR="$TEST_ROOT/gh"
  mkdir -p "$STUB_BIN" "$GH_STUB_DIR"
  cp "$BATS_TEST_DIRNAME/stubs/gh" "$BATS_TEST_DIRNAME/stubs/sleep" "$STUB_BIN/"
  chmod +x "$STUB_BIN"/*
  export PATH="$STUB_BIN:$PATH"
  export STUB_LOG="$TEST_ROOT/stub.log"
  : >"$STUB_LOG"
  export GIT_ORIGIN="$ORIGIN"
  unset RELEASE_POLL_INTERVAL RELEASE_POLL_TIMEOUT
  write_repository
}

# Fixture repository: the release scripts and every file the bump edits, at
# version 1.2.3 with Next Release 1.2.4, pushed to ORIGIN and tagged 1.2.3.
write_repository() {
  local url=https://github.com/darthjee/kerghan

  git init --quiet --bare "$ORIGIN"
  git init --quiet "$WORK"
  git -C "$WORK" symbolic-ref HEAD refs/heads/main
  git -C "$WORK" config user.name Tester
  git -C "$WORK" config user.email tester@example.com
  git -C "$WORK" remote add origin "$ORIGIN"
  git -C "$ORIGIN" symbolic-ref HEAD refs/heads/main

  mkdir -p "$WORK/scripts" "$WORK/frontend" "$WORK/backend"
  cp -R "$BATS_TEST_DIRNAME/../release.sh" "$BATS_TEST_DIRNAME/../release" \
    "$BATS_TEST_DIRNAME/../bump_version.sh" "$WORK/scripts/"
  chmod +x "$WORK/scripts/release.sh"

  printf '**Current Version:** [1.2.3](%s/releases/tag/1.2.3)\n\n**Next Release:** [1.2.4](%s/compare/1.2.3...main)\n' \
    "$url" "$url" >"$WORK/README.md"
  printf '{\n  "version": "1.2.3"\n}\n' >"$WORK/frontend/package.json"
  printf '{\n  "version": "1.2.3"\n}\n' >"$WORK/backend/package.json"

  git -C "$WORK" add -A
  git -C "$WORK" commit --quiet -m "initial"
  git -C "$WORK" tag 1.2.3
  git -C "$WORK" push --quiet origin main refs/tags/1.2.3
}

# run_release [args] - runs the fixture release.sh with no confirmation input.
run_release() {
  run "$WORK/scripts/release.sh" "$@" </dev/null
}

# assert_on_branch <branch> - WORK has that branch checked out and is clean.
assert_on_branch() {
  [ "$(git -C "$WORK" symbolic-ref --short HEAD)" = "$1" ]
  [ -z "$(git -C "$WORK" status --porcelain)" ]
}

# assert_no_branch <branch>
assert_no_branch() {
  if git -C "$WORK" show-ref --verify --quiet "refs/heads/$1"; then
    echo "unexpected branch $1" >&2
    return 1
  fi
}

assert_nothing_pushed() {
  [ "$(git -C "$ORIGIN" for-each-ref --format='%(refname)' | tr '\n' ' ')" = \
    "refs/heads/main refs/tags/1.2.3 " ]
}
