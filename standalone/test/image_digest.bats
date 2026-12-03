#!/usr/bin/env bats
# The release stamps KERGHAN_IMAGE_DIGEST / KERGHAN_IMAGE_DIGEST_OFFLINE into
# the released client (#626): image_ref then pins the outer image by digest
# (<repo>:<tag>[-offline]@sha256:<hex>) for the pinned tag only. Every test
# runs a stamped copy of the client, except where it checks the repository
# copy, which is never stamped. up, update --finish and diagnose share one
# digest-aware comparison (image_matches).
# shellcheck disable=SC2030,SC2031 # each test exports its own stub variables

load helpers/setup

eval "base_$(declare -f setup)"
eval "base_$(declare -f teardown)"

DIGEST="sha256:$(printf 'a%.0s' $(seq 1 64))"
DIGEST_OFFLINE="sha256:$(printf 'b%.0s' $(seq 1 64))"
# OTHER_DIGEST - a re-pushed tag: not the digest the client is stamped with.
OTHER_DIGEST="sha256:$(printf 'c%.0s' $(seq 1 64))"
URL_ARGS="-e FRONTEND_BASE_URL=http://127.0.0.1"

setup() {
  base_setup
  cp "$BATS_TEST_DIRNAME/stubs/curl" "$STUB_BIN/"
  chmod +x "$STUB_BIN/curl"
  unset KERGHAN_UPDATE_FROM KERGHAN_UPDATE_RESTART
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

# reason_of <current> <wanted> [current port] [port] - recreate_reason as
# computed by the stamped client; prints its output then `status=<rc>`.
reason_of() {
  # shellcheck disable=SC1090
  (source "$STAMPED" && {
    rc=0
    recreate_reason "$1" "$2" "${3:-3000}" "${4:-3000}" || rc=$?
    echo "status=$rc"
  }) 2>&1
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

# --- image_matches ----------------------------------------------------------

@test "image_matches: equal, gained digest match; differing or lost digest do not" {
  # shellcheck disable=SC1090
  source "$STAMPED"
  image_matches "$IMAGE" "$IMAGE"
  image_matches "$IMAGE@$DIGEST" "$IMAGE@$DIGEST"
  image_matches "$IMAGE" "$IMAGE@$DIGEST"
  ! image_matches "$IMAGE@$OTHER_DIGEST" "$IMAGE@$DIGEST" || false
  ! image_matches "$IMAGE@$DIGEST" "$IMAGE" || false
  ! image_matches "$IMAGE-offline" "$IMAGE@$DIGEST" || false
  ! image_matches "$IMAGE_REPO:$OLDER_VERSION" "$IMAGE@$DIGEST" || false
}

# --- recreate_reason --------------------------------------------------------

@test "recreate_reason: the same digest does not recreate" {
  [ "$(reason_of "$IMAGE@$DIGEST" "$IMAGE@$DIGEST")" = "status=0" ]
}

@test "recreate_reason: the same digest on another port only moves the port" {
  [ "$(reason_of "$IMAGE@$DIGEST" "$IMAGE@$DIGEST" 3000 4000)" = $'moving to port 4000\nstatus=0' ]
}

@test "recreate_reason: another digest at the same version recreates" {
  [ "$(reason_of "$IMAGE@$OTHER_DIGEST" "$IMAGE@$DIGEST")" = $'image digest changed\nstatus=0' ]
  [ "$(reason_of "$IMAGE-offline@$OTHER_DIGEST" "$IMAGE-offline@$DIGEST_OFFLINE")" = $'image digest changed\nstatus=0' ]
}

@test "recreate_reason: an instance started by tag is not recreated for the digest" {
  [ "$(reason_of "$IMAGE" "$IMAGE@$DIGEST")" = "status=0" ]
  [ "$(reason_of "$IMAGE-offline" "$IMAGE-offline@$DIGEST_OFFLINE")" = "status=0" ]
}

@test "recreate_reason: upgrades and variant switches with digests behave as by tag" {
  [ "$(reason_of "$IMAGE_REPO:$OLDER_VERSION@$OTHER_DIGEST" "$IMAGE@$DIGEST")" = \
    "upgrading $IMAGE_REPO:$OLDER_VERSION@$OTHER_DIGEST -> $IMAGE@$DIGEST"$'\nstatus=0' ]
  [ "$(reason_of "$IMAGE_REPO:$OLDER_VERSION" "$IMAGE@$DIGEST")" = \
    "upgrading $IMAGE_REPO:$OLDER_VERSION -> $IMAGE@$DIGEST"$'\nstatus=0' ]
  [ "$(reason_of "$IMAGE@$DIGEST" "$IMAGE-offline@$DIGEST_OFFLINE")" = \
    $'switching to the offline variant\nstatus=0' ]
}

@test "recreate_reason: a newer digest-pinned instance is a refused downgrade" {
  run reason_of "$IMAGE_REPO:$NEWER_VERSION@$OTHER_DIGEST" "$IMAGE@$DIGEST"
  assert_output_contains "kerghan: warning: the running instance uses $IMAGE_REPO:$NEWER_VERSION@$OTHER_DIGEST, newer than this CLI ($CURRENT_VERSION); downgrades are unsupported"
  assert_output_contains "kerghan: hint: install the kerghan CLI $NEWER_VERSION to manage this instance"
  assert_output_contains "status=1"
}

@test "up: a running instance started by tag is already running" {
  write_env_file
  export STUB_RUNNING_IMAGE="$IMAGE"
  run "$STAMPED" up
  [ "$status" -eq 0 ]
  assert_output_contains "Kerghan is already running at http://127.0.0.1:3000"
  [ -z "$(vault_calls)" ]
}

@test "up: a re-pushed tag recreates the instance on the stamped digest" {
  write_env_file
  export STUB_RUNNING_IMAGE="$IMAGE@$OTHER_DIGEST"
  run "$STAMPED" up
  [ "$status" -eq 0 ]
  assert_output_contains "image digest changed"
  [ "$(vault_calls | sed -n 1p)" = "vault down --name kerghan --stop-timeout 60" ]
  [ "$(vault_calls | sed -n 2p)" = "$(up_line "$IMAGE@$DIGEST")" ]
}

# --- diagnose ---------------------------------------------------------------

@test "diagnose: a stamped client reports the digest pin" {
  export STUB_RUNNING_IMAGE="$IMAGE@$DIGEST"
  run "$STAMPED" diagnose
  [ "$status" -eq 0 ]
  assert_output_contains "[info] image pinned by digest ($DIGEST)"
  refute_output_contains "config wants image"
}

@test "diagnose: no config-wants-image line when only the wanted reference gained a digest" {
  export STUB_RUNNING_IMAGE="$IMAGE"
  run "$STAMPED" diagnose
  [ "$status" -eq 0 ]
  refute_output_contains "config wants image"
}

@test "diagnose: a re-pushed tag is reported as a wanted image" {
  export STUB_RUNNING_IMAGE="$IMAGE@$OTHER_DIGEST"
  run "$STAMPED" diagnose
  assert_output_contains "[info] config wants image $IMAGE@$DIGEST; applies on the next 'kerghan up'"
}

@test "diagnose: an unstamped client reports a pull by tag" {
  export STUB_RUNNING_IMAGE="$IMAGE"
  run "$KERGHAN" diagnose
  [ "$status" -eq 0 ]
  assert_output_contains "[info] image pulled by tag (this client has no image digest)"
}

@test "diagnose: an image-tag override reports a pull by tag" {
  write_config "image-tag=latest"
  export STUB_RUNNING_IMAGE="$IMAGE_REPO:latest"
  run "$STAMPED" diagnose
  [ "$status" -eq 0 ]
  assert_output_contains "[info] image pulled by tag (image-tag=latest overrides the pinned version)"
  refute_output_contains "config wants image"
}

# --- update --finish comparisons ----------------------------------------------

@test "update --finish does not restart an instance started by the same tag" {
  write_env_file
  write_config "restart-on-update=always"
  export STUB_RUNNING_IMAGE="$IMAGE"
  run "$STAMPED" update --finish </dev/null
  [ "$status" -eq 0 ]
  refute_logged_prefix "vault up"
  refute_output_contains "docker image rm"
}

@test "update --finish downgrade hint with a running digest reference" {
  write_env_file
  export STUB_RUNNING_IMAGE="$IMAGE_REPO:$NEWER_VERSION@$OTHER_DIGEST"
  KERGHAN_UPDATE_FROM="$NEWER_VERSION" run "$STAMPED" update --finish </dev/null
  [ "$status" -eq 0 ]
  assert_logged "docker pull $IMAGE@$DIGEST"
  refute_logged_prefix "vault up"
  assert_output_contains "kerghan updated $NEWER_VERSION -> $CURRENT_VERSION"
  assert_output_contains "kerghan: hint: run 'kerghan down && kerghan up' to switch the instance to $CURRENT_VERSION"
}
