#!/usr/bin/env bats
# scripts/bump_version.sh: run in a temporary git repository holding copies of
# every file it edits. Needs git.

bats_require_minimum_version 1.5.0
# Reuses teardown (removes TEST_ROOT) and the assert_ / refute_ helpers.
load helpers/setup

SOURCE_ROOT="$BATS_TEST_DIRNAME/../.."
EDITED_FILES="README.md frontend/package.json backend/package.json
  standalone/bin/kerghan standalone/install.sh dockerfiles/production_kerghan/Dockerfile"

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/bump-version-test.XXXXXX")"
  REPO="$TEST_ROOT/repo"
  local file

  mkdir -p "$REPO/scripts"
  cp "$SOURCE_ROOT/scripts/bump_version.sh" "$REPO/scripts/"
  for file in $EDITED_FILES; do
    mkdir -p "$REPO/$(dirname "$file")"
    cp "$SOURCE_ROOT/$file" "$REPO/$file"
  done
  chmod 755 "$REPO/standalone/bin/kerghan"
  git init -q "$REPO"
  cd "$REPO"
}

# assert_unchanged [file to ignore] - every other edited file is as in the source.
assert_unchanged() {
  local file

  for file in $EDITED_FILES; do
    [ "$file" = "${1:-}" ] || cmp "$file" "$SOURCE_ROOT/$file"
  done
}

# assert_bumped <version> <next release>
assert_bumped() {
  local v=$1
  local url=https://github.com/darthjee/kerghan

  grep -qF "**Current Version:** [$v]($url/releases/tag/$v)" README.md
  grep -qF "**Next Release:** [$2]($url/compare/$v...main)" README.md
  grep -qF "\"version\": \"$v\"" frontend/package.json
  grep -qF "\"version\": \"$v\"" backend/package.json
  grep -qx "KERGHAN_VERSION=\"$v\"" standalone/bin/kerghan
  grep -qx "KERGHAN_VERSION=\"$v\"" standalone/install.sh
  grep -qx "FROM darthjee/kerghan:$v" dockerfiles/production_kerghan/Dockerfile
}

@test "bumps every file to the given version" {
  run bash scripts/bump_version.sh 7.8.9

  [ "$status" -eq 0 ]
  [[ "$output" == *"New version:  7.8.9"* ]]
  [[ "$output" == *"Next release: 7.8.10"* ]]
  assert_bumped 7.8.9 7.8.10
}

@test "without an argument prints the usage and changes nothing" {
  run bash scripts/bump_version.sh

  [ "$status" -eq 0 ]
  [[ "$output" == *"Usage:"* ]]
  assert_unchanged
}

@test "a file lacking its expected line stops the bump before any write" {
  local file

  for file in $EDITED_FILES; do
    echo "no version here" >"$file"

    run bash scripts/bump_version.sh 7.8.9

    [ "$status" -eq 1 ]
    [[ "$output" == *"$file has no line matching"* ]]
    assert_unchanged "$file"
    cp "$SOURCE_ROOT/$file" "$file"
  done
}

@test "a README lacking only the Next Release line changes nothing" {
  grep -vF '**Next Release:**' "$SOURCE_ROOT/README.md" >README.md

  run bash scripts/bump_version.sh 7.8.9

  [ "$status" -eq 1 ]
  [[ "$output" == *"Next Release"* ]]
  assert_unchanged README.md
}

@test "skips the optional files when they are absent" {
  rm standalone/bin/kerghan standalone/install.sh dockerfiles/production_kerghan/Dockerfile

  run bash scripts/bump_version.sh 7.8.9

  [ "$status" -eq 0 ]
  grep -qF '"version": "7.8.9"' backend/package.json
}

@test "running twice with the same version leaves the same result" {
  local file

  bash scripts/bump_version.sh 7.8.9
  for file in $EDITED_FILES; do
    cp "$file" "$TEST_ROOT/$(echo "$file" | tr / _)"
  done

  run bash scripts/bump_version.sh 7.8.9

  [ "$status" -eq 0 ]
  for file in $EDITED_FILES; do
    cmp "$file" "$TEST_ROOT/$(echo "$file" | tr / _)"
  done
}

@test "can bump again to a later version" {
  bash scripts/bump_version.sh 7.8.9
  bash scripts/bump_version.sh 8.0.0

  assert_bumped 8.0.0 8.0.1
}

@test "keeps the mode of the edited files" {
  bash scripts/bump_version.sh 7.8.9

  [ -x standalone/bin/kerghan ]
}

@test "rejects a version that is not X.Y.Z and changes nothing" {
  run bash scripts/bump_version.sh v7.8

  [ "$status" -eq 1 ]
  assert_unchanged
}
