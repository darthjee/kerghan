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

@test "no arguments only prints the usage" {
  run_release

  [ "$status" -eq 0 ]
  assert_output_contains "With no arguments it only prints this usage."
  refute_logged_prefix "gh "
  assert_on_branch main
  assert_no_branch release/1.2.4
  assert_nothing_pushed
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

# --- PR, CI waits and merge ---

PR_URL=https://github.com/darthjee/kerghan/pull/10

# classify <line>... - runs the pure classify_checks on <name>:<state> lines.
classify() {
  local line input=""

  # shellcheck source=../release/checks.sh
  source "$BATS_TEST_DIRNAME/../release/checks.sh"
  for line in "$@"; do
    input="$input${line%:*}"$'\t'"${line##*:}"$'\n'
  done
  classify_checks "$input"
}

@test "checks: green needs test succeeded and everything else passing" {
  classify test:SUCCESS other:NEUTRAL third:SKIPPED "ci/circleci: a:SUCCESS"
  [ "$CHECKS_RESULT" = green ]
}

@test "checks: nothing, or no test check, is pending" {
  classify
  [ "$CHECKS_RESULT" = pending ]
  classify other:SUCCESS
  [ "$CHECKS_RESULT" = pending ]
  classify test:SKIPPED
  [ "$CHECKS_RESULT" = pending ]
}

@test "checks: a pending entry is pending" {
  classify test:SUCCESS Codacy:PENDING
  [ "$CHECKS_RESULT" = pending ]
  classify test:SUCCESS status:EXPECTED
  [ "$CHECKS_RESULT" = pending ]
}

@test "checks: a failed, unknown or empty state is red" {
  local state

  for state in FAILURE ERROR CANCELLED TIMED_OUT ACTION_REQUIRED STALE ""; do
    classify test:SUCCESS "GitGuardian:$state" later:PENDING
    [ "$CHECKS_RESULT" = red ]
    [ "$CHECKS_FAILED" = GitGuardian ]
  done
}

# assert_stopped <exit code> <text> - also checks the failure report and that
# the checkout is restored.
assert_stopped() {
  [ "$status" -eq "$1" ]
  assert_output_contains "$2"
  assert_output_contains "Pull request: $PR_URL"
  assert_output_contains "Manual steps left:"
  assert_on_branch main
}

@test "a red check on the PR exits 3 without merging" {
  echo '[{"__typename":"CheckRun","name":"test","status":"COMPLETED","conclusion":"FAILURE"}]' \
    >"$GH_STUB_DIR/pr_rollup.json"

  run_release --yes

  assert_stopped 3 "Failing checks: test"
  refute_logged_prefix "gh pr merge"
}

@test "a red commit status on the PR exits 3" {
  echo '[{"__typename":"CheckRun","name":"test","status":"COMPLETED","conclusion":"SUCCESS"},
    {"__typename":"StatusContext","context":"ci/circleci: jasmine","state":"ERROR"}]' \
    >"$GH_STUB_DIR/pr_rollup.json"

  run_release --yes

  assert_stopped 3 "ci/circleci: jasmine"
}

@test "a conflicting PR exits 4" {
  echo CONFLICTING >"$GH_STUB_DIR/pr_mergeable"

  run_release --yes

  assert_stopped 4 "merge conflicts"
}

@test "a closed PR exits 5" {
  echo CLOSED >"$GH_STUB_DIR/pr_state"

  run_release --yes

  assert_stopped 5 "closed without being merged"
}

@test "a PR that cannot be merged exits 5" {
  echo BLOCKED >"$GH_STUB_DIR/pr_merge_state"

  run_release --yes

  assert_stopped 5 "mergeStateStatus is BLOCKED"
}

@test "a PR whose checks never appear times out with exit 5" {
  echo '[]' >"$GH_STUB_DIR/pr_rollup.json"
  export RELEASE_POLL_TIMEOUT=0

  run_release --yes

  assert_stopped 5 "Timed out waiting for the PR"
  refute_logged_prefix "gh pr merge"
}

@test "a failed PR query is retried and never read as green" {
  echo 2 >"$GH_STUB_DIR/pr_view_failures"

  run_release --yes

  [ "$status" -eq 0 ]
  [ "$(grep -c '^sleep 30' "$STUB_LOG")" -eq 2 ]
}

@test "a PR query that always fails times out instead of merging" {
  echo 1000 >"$GH_STUB_DIR/pr_view_failures"
  export RELEASE_POLL_TIMEOUT=0

  run_release --yes

  assert_stopped 5 "no successful gh query"
  refute_logged_prefix "gh pr merge"
}

@test "without confirmation input the PR is not merged" {
  run_release 1.2.4

  assert_stopped 1 "No input to read a confirmation from: not merged."
  refute_logged_prefix "gh pr merge"
}

@test "a refused confirmation does not merge" {
  run "$WORK/scripts/release.sh" 1.2.4 <<<"n"

  assert_stopped 1 "Not confirmed: not merged."
  refute_logged_prefix "gh pr merge"
}

@test "a refused merge exits 5" {
  touch "$GH_STUB_DIR/merge_fail"

  run_release --yes

  assert_stopped 5 "The merge was refused"
}

@test "a failed PR creation lists opening it among the manual steps" {
  touch "$GH_STUB_DIR/pr_create_fail"

  run_release --yes

  [ "$status" -eq 1 ]
  assert_output_contains "open a PR from release/1.2.4"
  assert_on_branch main
}

@test "a red check on the merge commit exits 3" {
  echo '[{"name":"test","status":"completed","conclusion":"failure"}]' >"$GH_STUB_DIR/check_runs.json"

  run_release --yes

  assert_stopped 3 "in main: test"
}

@test "a pending status on the merge commit times out with exit 5" {
  echo '[{"context":"ci/circleci: a","state":"pending"}]' >"$GH_STUB_DIR/statuses.json"
  export RELEASE_POLL_TIMEOUT=0

  run_release --yes

  assert_stopped 5 "in main. Last seen: pending: ci/circleci: a"
}

@test "a failed query on the merge commit is retried" {
  echo 1 >"$GH_STUB_DIR/api_failures"

  run_release --yes

  [ "$status" -eq 0 ]
  assert_output_contains "main is green."
}

# --- tag and GitHub release ---

CREATE="gh release create 1.2.4 --verify-tag --title 1.2.4 --generate-notes --latest=false"

# origin_commit <ref> - prints the commit of <ref> on origin.
origin_commit() {
  git -C "$ORIGIN" rev-parse "$1^{commit}"
}

# tag_on_origin <tag> <ref> - tags <ref> of WORK and pushes it.
tag_on_origin() {
  git -C "$WORK" tag "$1" "$2"
  git -C "$WORK" push --quiet origin "refs/tags/$1"
  git -C "$WORK" tag -d "$1" >/dev/null
}

@test "a full run merges, tags the merge commit and creates the release" {
  run "$WORK/scripts/release.sh" 1.2.4 <<<$'y\ny'

  [ "$status" -eq 0 ]
  [ "$(origin_commit refs/tags/1.2.4)" = "$(cat "$GH_STUB_DIR/merge_sha")" ]
  git -C "$ORIGIN" show main:README.md | grep -qF 'Current Version:** [1.2.4]'
  assert_logged "$CREATE"
  assert_output_contains "Released 1.2.4"
  assert_on_branch main
}

@test "--yes runs without any input" {
  run_release 1.3.0 --yes

  [ "$status" -eq 0 ]
  [ "$(origin_commit refs/tags/1.3.0)" = "$(cat "$GH_STUB_DIR/merge_sha")" ]
}

@test "the tag goes on the merge commit even when main moved on" {
  # A commit landing on main right after the merge.
  cat >"$ORIGIN/hooks/post-receive" <<'HOOK'
#!/usr/bin/env bash
while read -r _ new ref; do
  if [[ "$ref" == refs/heads/main ]]; then
    later=$(GIT_AUTHOR_NAME=o GIT_AUTHOR_EMAIL=o@example.com GIT_COMMITTER_NAME=o \
      GIT_COMMITTER_EMAIL=o@example.com git commit-tree -p "$new" -m later "$new^{tree}")
    git update-ref "$ref" "$later"
  fi
done
HOOK
  chmod +x "$ORIGIN/hooks/post-receive"

  run_release --yes

  [ "$status" -eq 0 ]
  [ "$(origin_commit refs/tags/1.2.4)" = "$(cat "$GH_STUB_DIR/merge_sha")" ]
  [ "$(origin_commit refs/tags/1.2.4)" != "$(origin_commit main)" ]
}

@test "without a second confirmation the merge stays and nothing is tagged" {
  run "$WORK/scripts/release.sh" 1.2.4 <<<"y"

  assert_stopped 1 "1.2.4 not pushed"
  run git -C "$ORIGIN" rev-parse --verify --quiet refs/tags/1.2.4
  [ "$status" -ne 0 ]
  refute_logged_prefix "gh release create"
}

@test "a tag on another commit is not moved" {
  # The tag appears on origin while the script runs.
  cat >"$STUB_BIN/sleep" <<STUB
#!/usr/bin/env bash
git -C "$ORIGIN" update-ref refs/tags/1.2.4 "$(git -C "$WORK" rev-parse HEAD)"
STUB
  echo 1 >"$GH_STUB_DIR/api_failures"

  run_release --yes

  assert_stopped 1 "The tag 1.2.4 on origin is on"
  [ "$(origin_commit refs/tags/1.2.4)" = "$(git -C "$WORK" rev-parse main)" ]
  refute_logged_prefix "gh release create"
}

@test "a tag already on the merge commit is skipped" {
  cat >"$STUB_BIN/sleep" <<STUB
#!/usr/bin/env bash
git -C "$ORIGIN" update-ref refs/tags/1.2.4 "\$(cat "$GH_STUB_DIR/merge_sha")"
STUB
  echo 1 >"$GH_STUB_DIR/api_failures"

  run_release --yes

  [ "$status" -eq 0 ]
  assert_output_contains "already on origin"
  assert_logged "$CREATE"
}

@test "an existing GitHub release is left as it is" {
  touch "$GH_STUB_DIR/release_exists"

  run_release --yes

  [ "$status" -eq 0 ]
  assert_output_contains "already exists"
  refute_logged_prefix "gh release create"
}

@test "a failed GitHub release prints the command to run by hand" {
  touch "$GH_STUB_DIR/release_create_fail"

  run_release --yes

  assert_stopped 1 "  - $CREATE"
  origin_commit refs/tags/1.2.4
}
