#!/usr/bin/env bats
# scripts/release.sh: real git against a local bare remote, gh stubbed. Needs
# git and jq.

bats_require_minimum_version 1.5.0
load helpers/release

@test "--help prints the usage, says --yes includes the tag, and changes nothing" {
  run_release --bogus --help

  [ "$status" -eq 0 ]
  assert_output_contains "This includes the tag, which"
  refute_logged_prefix "gh "
}

@test "an unknown flag exits 2" {
  run_release --force

  [ "$status" -eq 2 ]
  assert_output_contains "Unknown flag: --force"
}

@test "a malformed version exits 2" {
  local version

  for version in 1.2 v1.2.4 1.2.04 ""; do
    run_release "$version"
    [ "$status" -eq 2 ]
  done
  refute_logged_prefix "gh "
}

@test "two versions exit 2" {
  run_release 1.2.4 1.2.5

  [ "$status" -eq 2 ]
}

@test "a version not higher than the latest tag exits 2 before changing anything" {
  local version

  for version in 1.2.3 1.1.9 0.9.0; do
    run_release "$version"
    [ "$status" -eq 2 ]
    assert_output_contains "not higher than the latest tag, 1.2.3"
    assert_no_branch "release/$version"
  done
  assert_on_branch main
}

@test "an untracked file stops the preflight" {
  touch "$WORK/untracked"

  run_release --dry-run

  [ "$status" -eq 1 ]
  assert_output_contains "not clean"
  assert_no_branch release/1.2.4
}

@test "an unauthenticated gh stops the preflight" {
  touch "$GH_STUB_DIR/auth_fail"

  run_release --dry-run

  [ "$status" -eq 1 ]
  assert_output_contains "gh is not authenticated"
}

@test "a dry run commits the README Next Release locally and restores the checkout" {
  git -C "$WORK" checkout --quiet -b feature

  run_release --dry-run

  [ "$status" -eq 0 ]
  assert_output_contains "git branch -D release/1.2.4"
  assert_on_branch feature
  [ "$(git -C "$WORK" log -1 --format=%s release/1.2.4)" = "Release 1.2.4" ]
  git -C "$WORK" show release/1.2.4:backend/package.json | grep -qF '"version": "1.2.4"'
  assert_nothing_pushed
  refute_logged_prefix "gh pr create"
}

@test "a dry run releases the given version and restores a detached checkout" {
  local head
  head="$(git -C "$WORK" rev-parse HEAD)"
  git -C "$WORK" checkout --quiet --detach

  run_release 2.0.0 --dry-run

  [ "$status" -eq 0 ]
  [ "$(git -C "$WORK" rev-parse HEAD)" = "$head" ]
  run git -C "$WORK" symbolic-ref --quiet HEAD
  [ "$status" -ne 0 ]
  git -C "$WORK" show-ref --verify --quiet refs/heads/release/2.0.0
}

@test "a leftover local release branch stops the script" {
  git -C "$WORK" branch release/1.2.4

  run_release --dry-run

  [ "$status" -eq 1 ]
  assert_output_contains "local branch release/1.2.4 already exists"
}

@test "a leftover remote release branch stops the script" {
  git -C "$WORK" push --quiet origin main:release/1.2.4

  run_release --dry-run

  [ "$status" -eq 1 ]
  assert_output_contains "already exists on origin"
}

@test "an open release PR stops the script" {
  echo '[{"url":"https://github.com/darthjee/kerghan/pull/9"}]' >"$GH_STUB_DIR/pr_list.json"

  run_release --dry-run

  [ "$status" -eq 1 ]
  assert_output_contains "pull/9"
  assert_no_branch release/1.2.4
}

@test "a failing PR query is retried and stops the script" {
  touch "$GH_STUB_DIR/pr_list_fail"

  run_release --dry-run

  [ "$status" -eq 1 ]
  [ "$(grep -c '^gh pr list' "$STUB_LOG")" -eq 3 ]
  assert_no_branch release/1.2.4
}

@test "a failing bump leaves the checkout clean and removes the branch" {
  printf '#!/usr/bin/env bash\necho junk >>README.md\nexit 1\n' >"$WORK/scripts/bump_version.sh"
  git -C "$WORK" commit --quiet -am "break the bump"
  git -C "$WORK" push --quiet origin main

  run_release --dry-run

  [ "$status" -eq 1 ]
  assert_output_contains "The version bump failed"
  assert_on_branch main
  assert_no_branch release/1.2.4
}
