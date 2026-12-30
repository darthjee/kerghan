#!/usr/bin/env bats
# bin/release_kerghan_assets.sh: stage() stamps the standalone image digests of
# release/standalone-digests into the staged copy of the client only, and
# SHA256SUMS covers the stamped file. No test touches gh or the network.

bats_require_minimum_version 1.5.0
# Reuses teardown (removes TEST_ROOT) and the assert_output_contains helper.
load helpers/setup

ASSETS_SCRIPT="$BATS_TEST_DIRNAME/../../bin/release_kerghan_assets.sh"
FIXTURES="$BATS_TEST_DIRNAME/fixtures/release_assets"
ONLINE=sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
OFFLINE=sha256:ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/release-assets-test.XXXXXX")"
  WORK_DIR="$TEST_ROOT/repo"
  STAGE="$TEST_ROOT/stage"
  mkdir -p "$WORK_DIR/standalone/bin" "$WORK_DIR/release" "$STAGE"
  cp "$FIXTURES/kerghan" "$WORK_DIR/standalone/bin/kerghan"
  cp "$FIXTURES/install.sh" "$WORK_DIR/standalone/install.sh"
  cp "$FIXTURES/config.example" "$WORK_DIR/standalone/config.example"
  write_digests_file "online=$ONLINE" "offline=$OFFLINE"
  cd "$WORK_DIR" || return 1
  # shellcheck disable=SC1090
  source "$ASSETS_SCRIPT"
}

# write_digests_file <line...> - the release/standalone-digests of the fixture.
write_digests_file() {
  printf '%s\n' "$@" >"$WORK_DIR/release/standalone-digests"
}

@test "stage stamps both digests into the staged client" {
  run stage "$STAGE"
  [ "$status" -eq 0 ]
  [ "$(grep -c '^KERGHAN_IMAGE_DIGEST=' "$STAGE/kerghan")" -eq 1 ]
  [ "$(grep -c '^KERGHAN_IMAGE_DIGEST_OFFLINE=' "$STAGE/kerghan")" -eq 1 ]
  grep -qxF "KERGHAN_IMAGE_DIGEST=\"$ONLINE\"" "$STAGE/kerghan"
  grep -qxF "KERGHAN_IMAGE_DIGEST_OFFLINE=\"$OFFLINE\"" "$STAGE/kerghan"
}

@test "stage changes nothing else in the client and leaves the repository copy unchanged" {
  run stage "$STAGE"
  [ "$status" -eq 0 ]
  cmp "$FIXTURES/kerghan" "$WORK_DIR/standalone/bin/kerghan"
  # Emptying the two stamped values back gives the fixture byte for byte.
  sed -e "s/^KERGHAN_IMAGE_DIGEST=\"$ONLINE\"\$/KERGHAN_IMAGE_DIGEST=\"\"/" \
    -e "s/^KERGHAN_IMAGE_DIGEST_OFFLINE=\"$OFFLINE\"\$/KERGHAN_IMAGE_DIGEST_OFFLINE=\"\"/" \
    "$STAGE/kerghan" >"$TEST_ROOT/unstamped"
  cmp "$FIXTURES/kerghan" "$TEST_ROOT/unstamped"
  cmp "$FIXTURES/install.sh" "$STAGE/install.sh"
  cmp "$FIXTURES/config.example" "$STAGE/config.example"
  [ -x "$STAGE/kerghan" ]
  [ ! -e "$STAGE/kerghan.stamping" ]
}

@test "SHA256SUMS matches the stamped client" {
  run stage "$STAGE"
  [ "$status" -eq 0 ]
  [ "$(grep -c . "$STAGE/SHA256SUMS")" -eq 3 ]
  grep -qxF "$(cd "$STAGE" && sha256sum kerghan)" "$STAGE/SHA256SUMS"
  ! grep -qF "$(sha256sum <"$FIXTURES/kerghan" | cut -d' ' -f1)" "$STAGE/SHA256SUMS"
}

@test "a missing digests file fails before staging" {
  rm "$WORK_DIR/release/standalone-digests"
  run stage "$STAGE"
  [ "$status" -eq 1 ]
  assert_output_contains "release/standalone-digests is missing"
  [ ! -e "$STAGE/kerghan" ]
  [ ! -e "$STAGE/SHA256SUMS" ]
}

@test "a missing digest fails before staging" {
  write_digests_file "online=$ONLINE"
  run stage "$STAGE"
  [ "$status" -eq 1 ]
  assert_output_contains "exactly one offline= line (found 0)"
  write_digests_file "offline=$OFFLINE"
  run stage "$STAGE"
  [ "$status" -eq 1 ]
  assert_output_contains "exactly one online= line (found 0)"
  [ ! -e "$STAGE/SHA256SUMS" ]
}

@test "a malformed digest fails before staging" {
  local bad

  for bad in "" sha256:abc "${ONLINE^^}" "${ONLINE#sha256:}" "$ONLINE trailing"; do
    write_digests_file "online=$bad" "offline=$OFFLINE"
    run stage "$STAGE"
    [ "$status" -eq 1 ]
    assert_output_contains "The online= digest of release/standalone-digests is not sha256:<64 hex>"
  done
  write_digests_file "online=$ONLINE" "offline=$ONLINE/x"
  run stage "$STAGE"
  [ "$status" -eq 1 ]
  assert_output_contains "The offline= digest"
  [ ! -e "$STAGE/SHA256SUMS" ]
}

@test "a duplicated digest line fails" {
  write_digests_file "online=$ONLINE" "offline=$OFFLINE" "online=$OFFLINE"
  run stage "$STAGE"
  [ "$status" -eq 1 ]
  assert_output_contains "exactly one online= line (found 2)"
}

@test "a client without the stamp lines fails" {
  grep -v '^KERGHAN_IMAGE_DIGEST_OFFLINE=' "$FIXTURES/kerghan" >"$WORK_DIR/standalone/bin/kerghan"
  run stage "$STAGE"
  [ "$status" -eq 1 ]
  assert_output_contains "must hold the line KERGHAN_IMAGE_DIGEST_OFFLINE=\"\" exactly once (found 0)"
  [ ! -e "$STAGE/SHA256SUMS" ]
}

@test "a client with an already filled or duplicated stamp line fails" {
  sed -e "s/^KERGHAN_IMAGE_DIGEST=\"\"\$/KERGHAN_IMAGE_DIGEST=\"$ONLINE\"/" \
    "$FIXTURES/kerghan" >"$WORK_DIR/standalone/bin/kerghan"
  run stage "$STAGE"
  [ "$status" -eq 1 ]
  assert_output_contains "must hold the line KERGHAN_IMAGE_DIGEST=\"\" exactly once (found 0)"
  { cat "$FIXTURES/kerghan"; echo 'KERGHAN_IMAGE_DIGEST=""'; } >"$WORK_DIR/standalone/bin/kerghan"
  run stage "$STAGE"
  [ "$status" -eq 1 ]
  assert_output_contains "must hold the line KERGHAN_IMAGE_DIGEST=\"\" exactly once (found 2)"
  [ ! -e "$STAGE/SHA256SUMS" ]
}

@test "check_stamped refuses an unstamped client" {
  run check_stamped "$FIXTURES/kerghan"
  [ "$status" -eq 1 ]
  assert_output_contains "refusing to ship an unstamped client"
}

@test "check_pins still requires KERGHAN_VERSION to match CIRCLE_TAG" {
  CIRCLE_TAG=1.2.3 run check_pins
  [ "$status" -eq 0 ]
  CIRCLE_TAG=1.2.4 run check_pins
  [ "$status" -eq 1 ]
  assert_output_contains "standalone/bin/kerghan pins KERGHAN_VERSION=\"1.2.3\", expected \"1.2.4\"."
}

@test "sourcing runs nothing; executing with an unknown action prints usage" {
  run bash "$ASSETS_SCRIPT" bogus
  [ "$status" -eq 1 ]
  assert_output_contains "Usage:"
}

# --- latest ---

# mock_commands <tag...> - gh only logs its calls (and finds no release); git
# lists those tags as the ones of origin.
mock_commands() {
  export GH_LOG="$TEST_ROOT/gh.log"
  : >"$GH_LOG"
  REMOTE_TAGS="$*"

  gh() {
    echo "gh $*" >>"$GH_LOG"
    [ "$1 $2" != "release view" ]
  }
  git() {
    local tag
    for tag in $REMOTE_TAGS; do
      printf 'abc123\trefs/tags/%s\n' "$tag"
    done
  }
}

LATEST="gh release edit 1.10.0 --repo darthjee/kerghan --latest"

@test "a missing release is created with --latest=false" {
  mock_commands
  CIRCLE_TAG=1.10.0 run ensure_release
  [ "$status" -eq 0 ]
  grep -q '^gh release create 1.10.0 .* --latest=false$' "$GH_LOG"
}

@test "the highest tag is marked latest, comparing numerically" {
  mock_commands 1.2.0 1.9.0 1.10.0 '1.10.0^{}' 2.0.0-rc1 base
  CIRCLE_TAG=1.10.0 run mark_latest
  [ "$status" -eq 0 ]
  grep -qxF "$LATEST" "$GH_LOG"
}

@test "an older tag is not marked latest" {
  mock_commands 1.10.0 1.10.1
  CIRCLE_TAG=1.10.0 run mark_latest
  [ "$status" -eq 0 ]
  assert_output_contains "not the highest version (1.10.1)"
  [ ! -s "$GH_LOG" ]
}

@test "unreadable tags fail the job without marking latest" {
  mock_commands
  git() { return 128; }
  CIRCLE_TAG=1.10.0 run mark_latest
  [ "$status" -eq 1 ]
  assert_output_contains "Could not read the version tags"
  [ ! -s "$GH_LOG" ]
}

@test "an empty tag list fails the job" {
  mock_commands
  CIRCLE_TAG=1.10.0 run mark_latest
  [ "$status" -eq 1 ]
  [ ! -s "$GH_LOG" ]
}

@test "release marks latest only after the upload" {
  mock_commands 1.2.3
  stage() { :; }
  CIRCLE_TAG=1.2.3 GITHUB_TOKEN=token run release
  [ "$status" -eq 0 ]
  [ "$(cut -d' ' -f1-3 "$GH_LOG" | tr '\n' ';')" = \
    "gh release view;gh release create;gh release upload;gh release edit;" ]
}
