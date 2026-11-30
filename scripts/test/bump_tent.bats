#!/usr/bin/env bats
# scripts/bump_tent.sh: bumps the tent and tent-test pins of `images` in lockstep
# through scripts/bump_image.sh. docker is stubbed: no test touches the network.

bats_require_minimum_version 1.5.0
# Reuses teardown (removes TEST_ROOT) and the assert_ / refute_ helpers.
load helpers/setup

BUMP="$BATS_TEST_DIRNAME/../bump_tent.sh"
D1=sha256:1111111111111111111111111111111111111111111111111111111111111111
D2=sha256:2222222222222222222222222222222222222222222222222222222222222222
D3=sha256:3333333333333333333333333333333333333333333333333333333333333333
D4=sha256:4444444444444444444444444444444444444444444444444444444444444444

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/bump-tent-test.XXXXXX")"
  STUB_BIN="$TEST_ROOT/bin"
  mkdir -p "$STUB_BIN" "$TEST_ROOT/manifests"
  cp "$BATS_TEST_DIRNAME/stubs/docker" "$STUB_BIN/"
  chmod +x "$STUB_BIN"/*
  export PATH="$STUB_BIN:$PATH"
  export STUB_LOG="$TEST_ROOT/stub.log"
  : >"$STUB_LOG"
  export STUB_MANIFESTS_DIR="$TEST_ROOT/manifests"
  export ROOT="$TEST_ROOT/repo"
  write_tree "$ROOT" 9.1.0 "$D1" "$D2"
  manifest darthjee_tent_9.4.0 "$D3"
  manifest darthjee_tent-test_9.4.0 "$D4"
}

# manifest <fixture name> <digest> - a multi-arch index fixture.
manifest() {
  printf '{"digest":"%s","manifests":[%s,%s]}\n' "$2" \
    '{"platform":{"os":"linux","architecture":"amd64"}}' \
    '{"platform":{"os":"linux","architecture":"arm64"}}' >"$STUB_MANIFESTS_DIR/$1.json"
}

# write_tree <dir> <version> <tent digest> <tent-test digest> - a fixture
# repository pinning that Tent version. security.md never changes with it.
write_tree() {
  local dir=$1
  local v=$2
  local tent="darthjee/tent:$v@$3"
  local tent_test="darthjee/tent-test:$v@$4"

  mkdir -p "$dir/.circleci" "$dir/.claude/agents" "$dir/docs/agents/architecture"

  printf '%s\n' "tent=$tent" "tent-test=$tent_test" >"$dir/images"

  cat >"$dir/docker-compose.yml" <<EOF
services:
  kerghan_proxy:
    image: $tent
  proxy_tests:
    image: $tent_test
EOF

  cat >"$dir/.circleci/config.yml" <<EOF
jobs:
  proxy_extension_tests:
    docker:
      - image: $tent_test
  upload_proxy_files:
    docker:
      - image: $tent
EOF

  cat >"$dir/.claude/agents/proxy.md" <<EOF
two on one line: darthjee/tent:$v darthjee/tent-test:$v
EOF

  cat >"$dir/docs/agents/architecture/security.md" <<EOF
Verified in the \`darthjee/tent:9.1.0\` image; recheck on a Tent upgrade.
EOF
}

# snapshot - keeps a copy of the fixture tree for assert_unchanged.
snapshot() {
  cp -R "$ROOT" "$TEST_ROOT/snapshot"
}

assert_unchanged() {
  diff -r "$TEST_ROOT/snapshot" "$ROOT"
}

@test "bump moves tent and tent-test together, with every copy, nothing else" {
  write_tree "$TEST_ROOT/expected" 9.4.0 "$D3" "$D4"
  run bash "$BUMP" 9.4.0
  [ "$status" -eq 0 ]
  diff -r "$TEST_ROOT/expected" "$ROOT"
  assert_logged "docker buildx imagetools inspect darthjee/tent:9.4.0 --format {{json .Manifest}}"
  assert_logged "docker buildx imagetools inspect darthjee/tent-test:9.4.0 --format {{json .Manifest}}"
}

@test "nothing is written when tent-test cannot be resolved" {
  rm "$STUB_MANIFESTS_DIR/darthjee_tent-test_9.4.0.json"
  snapshot
  run bash "$BUMP" 9.4.0
  [ "$status" -ne 0 ]
  assert_output_contains "cannot inspect darthjee/tent-test:9.4.0"
  assert_unchanged
}

@test "nothing is written when tent is not multi-arch" {
  printf '{"digest":"%s"}\n' "$D3" >"$STUB_MANIFESTS_DIR/darthjee_tent_9.4.0.json"
  snapshot
  run bash "$BUMP" 9.4.0
  [ "$status" -ne 0 ]
  assert_output_contains "must be a multi-arch tag"
  assert_unchanged
}

@test "tent-test may be a single-platform manifest" {
  printf '{"digest":"%s"}\n' "$D4" >"$STUB_MANIFESTS_DIR/darthjee_tent-test_9.4.0.json"
  run bash "$BUMP" 9.4.0
  [ "$status" -eq 0 ]
  grep -qx "tent-test=darthjee/tent-test:9.4.0@$D4" "$ROOT/images"
}

@test "no argument is refused with a format error, touching nothing" {
  snapshot
  run bash "$BUMP"
  [ "$status" -ne 0 ]
  assert_output_contains "version must be in X.Y.Z format"
  assert_unchanged
}

@test "an empty argument is refused with a format error, touching nothing" {
  snapshot
  run bash "$BUMP" ""
  [ "$status" -ne 0 ]
  assert_output_contains "version must be in X.Y.Z format"
  assert_unchanged
}

@test "a malformed version is refused with a format error, touching nothing" {
  snapshot
  for bad in 9.4 v9.4.0 9.4.0-arm64 9.4.0.1 latest $'9.4.0\nlatest'; do
    run bash "$BUMP" "$bad"
    [ "$status" -ne 0 ]
    assert_output_contains "version must be in X.Y.Z format"
  done
  assert_unchanged
  refute_logged_prefix "docker"
}

@test "two arguments are refused, touching nothing" {
  snapshot
  run bash "$BUMP" 9.4.0 9.5.0
  [ "$status" -ne 0 ]
  assert_unchanged
}

@test "--check delegates to the generic check, without docker" {
  snapshot
  run bash "$BUMP" --check
  [ "$status" -eq 0 ]
  assert_output_contains "Every pin in images is well-formed and every copy matches."
  assert_unchanged
  refute_logged_prefix "docker"
}

@test "--check fails with the generic check on a drifted copy" {
  printf '%s\n' 'old darthjee/tent-test:9.0.0' >>"$ROOT/.claude/agents/proxy.md"
  run bash "$BUMP" --check
  [ "$status" -eq 1 ]
  assert_output_contains ".claude/agents/proxy.md:2: prose copy darthjee/tent-test:9.0.0 differs"
}
