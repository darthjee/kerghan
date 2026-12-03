#!/usr/bin/env bats
# The release stamps KERGHAN_IMAGE_DIGEST / KERGHAN_IMAGE_DIGEST_OFFLINE into
# the released client (#626): image_ref then pins the outer image by digest
# (<repo>:<tag>[-offline]@sha256:<hex>) for the pinned tag only. Every test
# runs a stamped copy of the client, except where it checks the repository
# copy, which is never stamped.
# shellcheck disable=SC2030,SC2031 # each test exports its own stub variables

load helpers/setup

eval "base_$(declare -f setup)"
eval "base_$(declare -f teardown)"

DIGEST="sha256:$(printf 'a%.0s' $(seq 1 64))"
DIGEST_OFFLINE="sha256:$(printf 'b%.0s' $(seq 1 64))"
URL_ARGS="-e FRONTEND_BASE_URL=http://127.0.0.1"

setup() {
  base_setup
  mkdir -p "$TEST_ROOT/install"
  STAMPED="$TEST_ROOT/install/kerghan"
  stamp_client "$KERGHAN" "$STAMPED"
}

# stamp_client <source> <target> - a copy of <source> with both digests
# stamped, as the release does.
stamp_client() {
  sed -e "s/^KERGHAN_IMAGE_DIGEST=\"\"\$/KERGHAN_IMAGE_DIGEST=\"$DIGEST\"/" \
    -e "s/^KERGHAN_IMAGE_DIGEST_OFFLINE=\"\"\$/KERGHAN_IMAGE_DIGEST_OFFLINE=\"$DIGEST_OFFLINE\"/" \
    "$1" >"$2"
  chmod 755 "$2"
}

# image_ref_of <client> <offline> [tag] - image_ref as computed by <client>.
image_ref_of() {
  # shellcheck disable=SC1090
  (source "$1" && image_ref "$2" ${3:+"$3"})
}

# up_line <image> - the expected `vault up` line with the defaults.
up_line() {
  echo "vault up --name kerghan --image $1 --env-file $ENV_FILE -p 127.0.0.1:3000:80 $URL_ARGS:3000 $DEFAULT_USER_ARGS --runtime auto --stop-timeout 60"
}

# --- the stamp lines --------------------------------------------------------

@test "the repository client holds both stamp lines once, empty, right after KERGHAN_VERSION" {
  [ "$(grep -c '^KERGHAN_IMAGE_DIGEST=""$' "$KERGHAN")" -eq 1 ]
  [ "$(grep -c '^KERGHAN_IMAGE_DIGEST_OFFLINE=""$' "$KERGHAN")" -eq 1 ]
  [ "$(grep -c '^KERGHAN_IMAGE_DIGEST' "$KERGHAN")" -eq 2 ]
  local version_line digest_line
  version_line="$(grep -n '^KERGHAN_VERSION=' "$KERGHAN" | cut -d: -f1)"
  digest_line="$(grep -n '^KERGHAN_IMAGE_DIGEST=' "$KERGHAN" | cut -d: -f1)"
  [ "$digest_line" -gt "$version_line" ]
  # Only comment lines between them.
  [ -z "$(sed -n "$((version_line + 1)),$((digest_line - 1))p" "$KERGHAN" | grep -v '^#')" ]
}

@test "the stamped copy matches the release's line shape" {
  grep -qxE 'KERGHAN_IMAGE_DIGEST="sha256:[0-9a-f]{64}"' "$STAMPED"
  grep -qxE 'KERGHAN_IMAGE_DIGEST_OFFLINE="sha256:[0-9a-f]{64}"' "$STAMPED"
}

# --- image_ref --------------------------------------------------------------

@test "an unstamped client prints the plain tag references" {
  [ "$(image_ref_of "$KERGHAN" false)" = "$IMAGE_REPO:$CURRENT_VERSION" ]
  [ "$(image_ref_of "$KERGHAN" true)" = "$IMAGE_REPO:$CURRENT_VERSION-offline" ]
  [ "$(image_ref_of "$KERGHAN" false "$CURRENT_VERSION")" = "$IMAGE_REPO:$CURRENT_VERSION" ]
}

@test "a stamped client appends each variant's digest to the pinned tag" {
  [ "$(image_ref_of "$STAMPED" false)" = "$IMAGE_REPO:$CURRENT_VERSION@$DIGEST" ]
  [ "$(image_ref_of "$STAMPED" true)" = "$IMAGE_REPO:$CURRENT_VERSION-offline@$DIGEST_OFFLINE" ]
  [ "$(image_ref_of "$STAMPED" false "$CURRENT_VERSION")" = "$IMAGE_REPO:$CURRENT_VERSION@$DIGEST" ]
  [ "$(image_ref_of "$STAMPED" true "$CURRENT_VERSION")" = "$IMAGE_REPO:$CURRENT_VERSION-offline@$DIGEST_OFFLINE" ]
}

@test "a stamped client keeps another tag plain" {
  local tag
  for tag in "$OLDER_VERSION" "$NEWER_VERSION" latest; do
    [ "$(image_ref_of "$STAMPED" false "$tag")" = "$IMAGE_REPO:$tag" ]
    [ "$(image_ref_of "$STAMPED" true "$tag")" = "$IMAGE_REPO:$tag-offline" ]
  done
}

@test "a client with only the online digest stamped pins only the online variant" {
  sed -e "s/^KERGHAN_IMAGE_DIGEST=\"\"\$/KERGHAN_IMAGE_DIGEST=\"$DIGEST\"/" "$KERGHAN" >"$STAMPED"
  [ "$(image_ref_of "$STAMPED" false)" = "$IMAGE_REPO:$CURRENT_VERSION@$DIGEST" ]
  [ "$(image_ref_of "$STAMPED" true)" = "$IMAGE_REPO:$CURRENT_VERSION-offline" ]
}

# --- up ---------------------------------------------------------------------

@test "up passes the digest reference to vault up --image" {
  write_env_file
  run "$STAMPED" up
  [ "$status" -eq 0 ]
  [ "$(vault_calls)" = "$(up_line "$IMAGE@$DIGEST")" ]
}

@test "up --offline passes the offline digest reference" {
  write_env_file
  run "$STAMPED" up --offline
  [ "$status" -eq 0 ]
  [ "$(vault_calls)" = "$(up_line "$IMAGE-offline@$DIGEST_OFFLINE")" ]
}

@test "up with image-tag=$CURRENT_VERSION (the pinned version) still pins the digest" {
  write_env_file
  write_config "image-tag=$CURRENT_VERSION"
  run "$STAMPED" up
  [ "$status" -eq 0 ]
  [ "$(vault_calls)" = "$(up_line "$IMAGE@$DIGEST")" ]
}

@test "up with another image-tag runs it by tag" {
  write_env_file
  write_config "image-tag=latest"
  run "$STAMPED" up
  [ "$status" -eq 0 ]
  [ "$(vault_calls)" = "$(up_line "$IMAGE_REPO:latest")" ]
  : >"$STUB_LOG"
  write_config "image-tag=$OLDER_VERSION"
  run "$STAMPED" up --offline
  [ "$status" -eq 0 ]
  [ "$(vault_calls)" = "$(up_line "$IMAGE_REPO:$OLDER_VERSION-offline")" ]
}

# --- update -----------------------------------------------------------------

@test "update --finish pulls the digest reference" {
  write_env_file
  run "$STAMPED" update --finish </dev/null
  [ "$status" -eq 0 ]
  assert_logged "docker pull $IMAGE@$DIGEST"
}

@test "update --finish pulls the offline digest reference for variant=offline" {
  write_env_file
  write_config "variant=offline"
  run "$STAMPED" update --finish </dev/null
  [ "$status" -eq 0 ]
  assert_logged "docker pull $IMAGE-offline@$DIGEST_OFFLINE"
}

@test "update --finish pulls by tag under an image-tag override" {
  write_env_file
  write_config "image-tag=latest"
  run "$STAMPED" update --finish </dev/null
  [ "$status" -eq 0 ]
  assert_logged "docker pull $IMAGE_REPO:latest"
}
