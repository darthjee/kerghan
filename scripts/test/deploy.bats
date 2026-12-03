#!/usr/bin/env bats
# scripts/deploy.sh: CI deploy of a release on Render. The service is image-backed:
# a deploy of darthjee/kerghan, pinned to the digest release-kerghan recorded, is
# requested.

bats_require_minimum_version 1.5.0
load helpers/setup

# on_latest_tag - a CI deploy job of tag 1.2.3, which is the latest commit.
on_latest_tag() {
  export CIRCLE_TAG=1.2.3 STUB_GIT_TAGS="1.2.2 1.2.3" STUB_GIT_DESCRIBE=1.2.3
}

# malformed_digests - values that are not sha256:<64 lowercase hex>.
malformed_digests() {
  printf '%s\n' "" "1.2.3" "sha256:abc" "${DIGEST#sha256:}" "${DIGEST}a" "$DIGEST " \
    "sha512:${DIGEST#sha256:}" "sha256:$(printf 'A%.0s' {1..64})" \
    "docker.io/darthjee/kerghan@$DIGEST"
}

@test "deploy on the latest tag deploys the recorded digest and waits for live" {
  write_digest_file
  on_latest_tag
  export STUB_DEPLOY_STATUSES="build_in_progress update_in_progress live"
  run "$DEPLOY" deploy
  [ "$status" -eq 0 ]
  assert_logged "$(deploy_post)"
  refute_logged_prefix "curl PATCH"
  assert_output_contains "DEPLOYING 1.2.3 AS docker.io/darthjee/kerghan@$DIGEST"
  assert_output_contains "DEPLOYMENT STATUS live"
  [ "$(grep -c '^curl GET .*/deploys/dep-1 $' "$STUB_LOG")" -eq 3 ]
}

@test "the digest file defaults to release/kerghan-digest next to scripts/" {
  mkdir -p "$TEST_ROOT/repo/scripts" "$TEST_ROOT/repo/release"
  cp "$DEPLOY" "$BATS_TEST_DIRNAME/../render.sh" "$TEST_ROOT/repo/scripts/"
  printf 'kerghan=%s\n' "$DIGEST" >"$TEST_ROOT/repo/release/kerghan-digest"
  unset KERGHAN_DIGEST_FILE
  on_latest_tag
  run bash "$TEST_ROOT/repo/scripts/deploy.sh" deploy
  [ "$status" -eq 0 ]
  assert_logged "$(deploy_post)"
}

@test "deploy is skipped when the commit is not the latest tag" {
  export CIRCLE_TAG=1.2.3 STUB_GIT_TAGS="1.2.3" STUB_GIT_DESCRIBE=1.2.3-2-gabcdef
  run "$DEPLOY" deploy
  [ "$status" -eq 0 ]
  assert_output_contains "Not last commit"
  refute_logged_prefix "curl"
}

@test "a missing digest file fails without calling the Render API" {
  on_latest_tag
  run "$DEPLOY" deploy
  [ "$status" -eq 1 ]
  assert_output_contains "release-kerghan"
  refute_logged_prefix "curl"
}

@test "a digest file without a kerghan= line fails without calling the Render API" {
  write_digest_file "online=$DIGEST"
  on_latest_tag
  run "$DEPLOY" deploy
  [ "$status" -eq 1 ]
  assert_output_contains "exactly one kerghan= line"
  assert_output_contains "release-kerghan"
  refute_logged_prefix "curl"
}

@test "a duplicated kerghan= line fails without calling the Render API" {
  on_latest_tag
  for second in "kerghan=$DIGEST" "kerghan="; do
    write_digest_file "kerghan=$DIGEST" "$second"
    run "$DEPLOY" deploy
    [ "$status" -eq 1 ]
    assert_output_contains "exactly one kerghan= line"
    refute_logged_prefix "curl"
  done
}

@test "a malformed digest in the file fails without calling the Render API" {
  on_latest_tag
  while IFS= read -r bad; do
    write_digest_file "kerghan=$bad"
    run "$DEPLOY" deploy
    [ "$status" -eq 1 ]
    assert_output_contains "invalid image digest"
    assert_output_contains "release-kerghan"
    refute_logged_prefix "curl"
  done < <(malformed_digests)
}

@test "force_deploy with a malformed digest fails without calling the Render API" {
  while IFS= read -r bad; do
    run "$DEPLOY" force_deploy 1.2.3 "$bad"
    [ "$status" -eq 1 ]
    assert_output_contains "invalid image digest"
    assert_output_contains "release-kerghan"
    refute_logged_prefix "curl"
  done < <(malformed_digests)
}

@test "force_deploy without a digest fails, even with a digest file present" {
  write_digest_file
  run "$DEPLOY" force_deploy 1.2.3
  [ "$status" -eq 1 ]
  assert_output_contains "invalid image digest"
  refute_logged_prefix "curl"
}

@test "force_deploy deploys the given digest, not one from the file or the tag" {
  write_digest_file
  other="sha256:$(printf 'e%.0s' {1..64})"
  run "$DEPLOY" force_deploy 1.2.3 "$other"
  [ "$status" -eq 0 ]
  assert_logged "$(deploy_post "$other")"
  [ "$(grep -c '^curl POST ' "$STUB_LOG")" -eq 1 ]
  refute_logged_prefix "curl PATCH"
}

@test "force_deploy without a tag fails without calling the Render API" {
  run "$DEPLOY" force_deploy "" "$DIGEST"
  [ "$status" -eq 1 ]
  assert_output_contains "a release tag is required"
  refute_logged_prefix "curl"
}

@test "deploy without CIRCLE_TAG is rejected without calling the Render API" {
  write_digest_file
  export STUB_GIT_TAGS="1.2.3" STUB_GIT_DESCRIBE=1.2.3
  run "$DEPLOY" deploy
  [ "$status" -eq 1 ]
  assert_output_contains "a release tag is required"
  refute_logged_prefix "curl"
}

@test "an unknown RENDER_SERVICE_NAME exits non-zero without deploying" {
  export RENDER_SERVICE_NAME=missing
  run "$DEPLOY" force_deploy 1.2.3 "$DIGEST"
  [ "$status" -eq 1 ]
  assert_output_contains "render service not found: missing"
  refute_logged_prefix "curl POST"
}

@test "a rejected deploy request exits non-zero without watching" {
  export STUB_DEPLOY_FAIL=1
  run "$DEPLOY" force_deploy 1.2.3 "$DIGEST"
  [ "$status" -eq 1 ]
  assert_output_contains "deploy request failed"
  refute_logged_prefix "curl GET https://api.render.com/v1/services/srv-123/deploys/"
}

@test "a deploy response without an id exits non-zero without watching" {
  export STUB_DEPLOY_RESPONSE='{}'
  run "$DEPLOY" force_deploy 1.2.3 "$DIGEST"
  [ "$status" -eq 1 ]
  assert_output_contains "returned no deploy id"
  refute_logged_prefix "curl GET https://api.render.com/v1/services/srv-123/deploys/"
}

@test "a deployment that never goes live times out non-zero" {
  export STUB_DEPLOY_STATUSES="update_in_progress"
  run "$DEPLOY" force_deploy 1.2.3 "$DIGEST"
  [ "$status" -eq 1 ]
  assert_output_contains "timed out"
}

@test "watch follows the last deployment until live" {
  export STUB_GIT_TAGS="1.2.3" STUB_GIT_DESCRIBE=1.2.3
  run "$DEPLOY" watch
  [ "$status" -eq 0 ]
  assert_logged "curl GET https://api.render.com/v1/services/srv-123/deploys?limit=1 "
  assert_output_contains "DEPLOYMENT STATUS live"
}

@test "a build_failed deployment exits non-zero" {
  export STUB_DEPLOY_STATUSES="build_in_progress build_failed"
  run "$DEPLOY" force_deploy 1.2.3 "$DIGEST"
  [ "$status" -eq 1 ]
  assert_output_contains "DEPLOYMENT STATUS build_failed"
}

@test "a update_failed deployment exits non-zero" {
  export STUB_DEPLOY_STATUSES="build_in_progress update_failed"
  run "$DEPLOY" force_deploy 1.2.3 "$DIGEST"
  [ "$status" -eq 1 ]
  assert_output_contains "DEPLOYMENT STATUS update_failed"
}

@test "a pre_deploy_failed deployment exits non-zero" {
  export STUB_DEPLOY_STATUSES="build_in_progress pre_deploy_failed"
  run "$DEPLOY" force_deploy 1.2.3 "$DIGEST"
  [ "$status" -eq 1 ]
  assert_output_contains "DEPLOYMENT STATUS pre_deploy_failed"
}

@test "a canceled deployment exits non-zero" {
  export STUB_DEPLOY_STATUSES="build_in_progress canceled"
  run "$DEPLOY" force_deploy 1.2.3 "$DIGEST"
  [ "$status" -eq 1 ]
  assert_output_contains "DEPLOYMENT STATUS canceled"
}

@test "a deactivated deployment exits non-zero" {
  export STUB_DEPLOY_STATUSES="build_in_progress deactivated"
  run "$DEPLOY" force_deploy 1.2.3 "$DIGEST"
  [ "$status" -eq 1 ]
  assert_output_contains "DEPLOYMENT STATUS deactivated"
}
