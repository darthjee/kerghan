#!/usr/bin/env bats
# bin/release_kerghan_standalone.sh: reads the pinned references of `images` and
# save_image pulls the per-arch manifest of the pinned index by digest.

bats_require_minimum_version 1.5.0
load helpers/release_standalone

D1=sha256:1111111111111111111111111111111111111111111111111111111111111111
D2=sha256:2222222222222222222222222222222222222222222222222222222222222222
D3=sha256:3333333333333333333333333333333333333333333333333333333333333333
D4=sha256:4444444444444444444444444444444444444444444444444444444444444444
D5=sha256:5555555555555555555555555555555555555555555555555555555555555555
PINNED=sha256:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee
ONLINE_DIGEST=sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
OFFLINE_DIGEST=sha256:ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff
# Index digest of darthjee/kerghan:1.2.3, as release-kerghan hands it over.
KERGHAN_DIGEST=sha256:abababababababababababababababababababababababababababababababab
KERGHAN_PINNED=darthjee/kerghan:1.2.3@$KERGHAN_DIGEST
MULTI_ARCH_MESSAGE="every image shipped in the standalone distribution must be a multi-arch tag."

@test "ref_repo, ref_tag and ref_digest split a pinned reference" {
  [ "$(ref_repo "darthjee/tent:1.4.0@$PINNED")" = darthjee/tent ]
  [ "$(ref_tag "darthjee/tent:1.4.0@$PINNED")" = 1.4.0 ]
  [ "$(ref_digest "darthjee/tent:1.4.0@$PINNED")" = "$PINNED" ]
  [ "$(ref_repo "docker:27.5.1-cli@$PINNED")" = docker ]
  [ "$(ref_tag "docker:27.5.1-cli@$PINNED")" = 27.5.1-cli ]
}

@test "ref_repo, ref_tag and ref_digest handle a tag-only reference" {
  [ "$(ref_repo darthjee/kerghan:1.2.3)" = darthjee/kerghan ]
  [ "$(ref_tag darthjee/kerghan:1.2.3)" = 1.2.3 ]
  [ -z "$(ref_digest darthjee/kerghan:1.2.3)" ]
}

@test "every image reference comes from the images file" {
  [ "$TENT_IMAGE" = "$PIN_TENT" ]
  [ "$MYSQL_IMAGE" = "$PIN_MYSQL" ]
  [ "$MYSQL_LEGACY_IMAGE" = "$PIN_MYSQL_LEGACY" ]
  [ "$LOGS_IMAGE" = "$PIN_DOCKER_CLI" ]
  [ "$BINFMT_IMAGE" = "$PIN_BINFMT" ]
  [ "$BUILDKIT_IMAGE" = "$PIN_BUILDKIT" ]
}

@test "setup_builder runs the pinned binfmt image" {
  run setup_builder
  [ "$status" -eq 0 ]
  assert_logged "docker run --privileged --rm $PIN_BINFMT --install all"
}

@test "setup_builder creates the builder from the pinned BuildKit image" {
  run setup_builder
  [ "$status" -eq 0 ]
  assert_logged "docker buildx create --use --driver docker-container --driver-opt image=$PIN_BUILDKIT"
  [ "$(grep -c '^docker buildx create' "$STUB_LOG")" -eq 1 ]
}

@test "pinned reference: inspects the pinned index, pulls its platform digest and re-tags repo:tag" {
  export STUB_ARCH=arm64
  run save_image arm64 "$PIN_MYSQL" mysql
  [ "$status" -eq 0 ]
  assert_logged "docker buildx imagetools inspect $PIN_MYSQL --format {{json .Manifest}}"
  assert_logged "docker pull mysql@$D3"
  assert_logged "docker tag mysql@$D3 mysql:8.4.11"
  assert_logged "docker image inspect -f {{.Architecture}} mysql:8.4.11"
  assert_logged "docker save mysql:8.4.11 -o $IMAGES_DIR/arm64/mysql.tar"
  ! grep -E '^docker (tag|save|image inspect) .*mysql:8\.4\.11@' "$STUB_LOG"
}

@test "pinned reference with a namespace: pulls by repository, never inside the digest" {
  export STUB_ARCH=arm64
  run save_image arm64 "$PIN_TENT" tent
  [ "$status" -eq 0 ]
  assert_logged "docker pull darthjee/tent@$D4"
  assert_logged "docker tag darthjee/tent@$D4 darthjee/tent:9.9.9"
  assert_logged "docker save darthjee/tent:9.9.9 -o $IMAGES_DIR/arm64/tent.tar"
}

@test "index, arm64: pulls the arm64 digest, tags and saves" {
  export STUB_ARCH=arm64
  run save_image arm64 darthjee/kerghan:1.2.3 kerghan
  [ "$status" -eq 0 ]
  assert_logged "docker pull darthjee/kerghan@$D2"
  assert_logged "docker tag darthjee/kerghan@$D2 darthjee/kerghan:1.2.3"
  assert_logged "docker save darthjee/kerghan:1.2.3 -o $IMAGES_DIR/arm64/kerghan.tar"
}

@test "index, amd64: pulls the amd64 digest" {
  export STUB_ARCH=amd64
  run save_image amd64 darthjee/kerghan:1.2.3 kerghan
  [ "$status" -eq 0 ]
  assert_logged "docker pull darthjee/kerghan@$D1"
}

@test "mysql-like index: picks the arm64 v8 digest, never an attestation" {
  export STUB_ARCH=arm64
  run save_image arm64 "$PIN_MYSQL" mysql
  [ "$status" -eq 0 ]
  assert_logged "docker pull mysql@$D3"
  refute_logged_prefix "docker pull mysql@$D4"
  refute_logged_prefix "docker pull mysql@$D5"
}

@test "docker cli index: picks each arch digest and saves docker-cli.tar" {
  export STUB_ARCH=arm64
  run save_image arm64 "$PIN_DOCKER_CLI" docker-cli
  [ "$status" -eq 0 ]
  assert_logged "docker pull docker@$D3"
  assert_logged "docker tag docker@$D3 docker:27.5.1-cli"
  assert_logged "docker save docker:27.5.1-cli -o $IMAGES_DIR/arm64/docker-cli.tar"
  refute_logged_prefix "docker pull docker@$D4"
}

@test "docker cli index, amd64: pulls the amd64 digest" {
  export STUB_ARCH=amd64
  run save_image amd64 "$PIN_DOCKER_CLI" docker-cli
  [ "$status" -eq 0 ]
  assert_logged "docker pull docker@$D1"
}

@test "single-platform manifest: pulls its own digest" {
  export STUB_ARCH=arm64
  run save_image arm64 single_platform:1.0 x
  [ "$status" -eq 0 ]
  assert_logged "docker pull single_platform@$D5"
  assert_logged "docker tag single_platform@$D5 single_platform:1.0"
}

@test "require_platform_manifest: passes on a multi-arch pin for both arches" {
  run require_platform_manifest amd64 "$PIN_TENT"
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  run require_platform_manifest arm64 "$PIN_TENT"
  [ "$status" -eq 0 ]
  [ -z "$output" ]
}

@test "require_platform_manifest: aborts when the tag lacks the arch" {
  run require_platform_manifest arm64 only_amd64:1.0
  [ "$status" -eq 1 ]
  [ "$output" = "only_amd64:1.0 has no linux/arm64 manifest; $MULTI_ARCH_MESSAGE" ]
  refute_logged_prefix "docker pull"
}

@test "require_platform_manifest: aborts on a single-platform tag (not an index)" {
  for arch in amd64 arm64; do
    run require_platform_manifest "$arch" single_platform:1.0
    [ "$status" -eq 1 ]
    [ "$output" = "single_platform:1.0 has no linux/$arch manifest; $MULTI_ARCH_MESSAGE" ]
  done
  refute_logged_prefix "docker pull"
}

@test "require_platform_manifest: a missing tag fails with the inspect error only" {
  run require_platform_manifest arm64 missing:1.0
  [ "$status" -eq 1 ]
  [[ "$output" == *"no fixture"* ]]
  [[ "$output" != *"must be a multi-arch tag"* ]]
}

# stub_save_image - records the save_image calls of save_images.
stub_save_image() {
  save_image() { echo "save_image $*" >>"$STUB_LOG"; }
}

@test "save_images: saves each pinned image for each architecture" {
  stub_save_image
  run save_images 1.2.3 "$KERGHAN_DIGEST"
  [ "$status" -eq 0 ]
  for arch in amd64 arm64; do
    assert_logged "save_image $arch $KERGHAN_PINNED kerghan"
    assert_logged "save_image $arch $PIN_MYSQL mysql"
    assert_logged "save_image $arch $PIN_MYSQL_LEGACY mysql-legacy"
    assert_logged "save_image $arch $PIN_TENT tent"
    assert_logged "save_image $arch $PIN_DOCKER_CLI docker-cli"
  done
}

@test "save_images: never saves the phpmyadmin image (online variant only)" {
  stub_save_image
  run save_images 1.2.3 "$KERGHAN_DIGEST"
  [ "$status" -eq 0 ]
  ! grep -q phpmyadmin "$STUB_LOG"
}

@test "save_images: guards every pinned image, the kerghan one included" {
  stub_save_image
  run save_images 1.2.3 "$KERGHAN_DIGEST"
  [ "$status" -eq 0 ]
  for arch in amd64 arm64; do
    for pin in "$KERGHAN_PINNED" "$PIN_TENT" "$PIN_MYSQL" "$PIN_MYSQL_LEGACY" "$PIN_DOCKER_CLI"; do
      assert_logged "docker buildx imagetools inspect $pin --format {{json .Manifest}}"
    done
  done
}

@test "save_images: the kerghan tarball is saved from the pinned index under its plain tag" {
  save_shipped_image() {
    if [ "$3" = kerghan ]; then
      export STUB_ARCH=$1
      require_platform_manifest "$1" "$2"
      save_image "$@"
    fi
  }
  run save_images 1.2.3 "$KERGHAN_DIGEST"
  [ "$status" -eq 0 ]
  assert_logged "docker pull darthjee/kerghan@$D1"
  assert_logged "docker pull darthjee/kerghan@$D2"
  for arch in amd64 arm64; do
    assert_logged "docker save darthjee/kerghan:1.2.3 -o $IMAGES_DIR/$arch/kerghan.tar"
  done
  ! grep -E '^docker (tag|save|image inspect) .*darthjee/kerghan:1\.2\.3@' "$STUB_LOG"
}

# assert_guard_stops <variable> <name> - an image lacking arm64 is saved for
# amd64 only, and the release stops before saving it for arm64.
assert_guard_stops() {
  stub_save_image
  printf -v "$1" '%s' only_amd64:1.0
  run save_images 1.2.3 "$KERGHAN_DIGEST"
  [ "$status" -eq 1 ]
  [[ "$output" == *"only_amd64:1.0 has no linux/arm64 manifest; $MULTI_ARCH_MESSAGE"* ]]
  assert_logged "save_image amd64 only_amd64:1.0 $2"
  refute_logged_prefix "save_image arm64 only_amd64:1.0"
}

@test "save_images: the guard stops on a Tent pin lacking an arch" {
  assert_guard_stops TENT_IMAGE tent
}

@test "save_images: the guard stops on a MySQL pin lacking an arch" {
  assert_guard_stops MYSQL_IMAGE mysql
}

@test "save_images: the guard stops on a legacy MySQL pin lacking an arch" {
  assert_guard_stops MYSQL_LEGACY_IMAGE mysql-legacy
}

@test "save_images: the guard stops on a docker cli pin lacking an arch" {
  assert_guard_stops LOGS_IMAGE docker-cli
}

# release_with <images file content> - runs `release` in a fresh shell that
# sourced the release script from a directory holding that `images` file.
release_with() {
  printf '%s\n' "$1" >"$REPO/images"
  run bash -c 'cd "$1" && source "$2" && CIRCLE_TAG=1.2.3 release' _ "$REPO" "$RELEASE_SCRIPT"
}

@test "require_pins passes on the fixture images file" {
  run require_pins
  [ "$status" -eq 0 ]
  [ -z "$output" ]
}

@test "a missing pin aborts the release before any docker call" {
  for key in tent mysql mysql-legacy docker-cli binfmt buildkit phpmyadmin; do
    release_with "$(images_lines | grep -v "^$key=")"
    [ "$status" -eq 1 ]
    [[ "$output" == *"images file has no $key= entry"* ]]
  done
  refute_logged_prefix "docker"
}

@test "an empty pin aborts the release before any docker call" {
  for key in tent mysql mysql-legacy docker-cli binfmt buildkit phpmyadmin; do
    release_with "$(images_lines | sed "s/^$key=.*/$key=/")"
    [ "$status" -eq 1 ]
    [[ "$output" == *"images file has no $key= entry"* ]]
  done
  refute_logged_prefix "docker"
}

@test "a pin without a digest aborts the release before any docker call" {
  release_with "$(images_lines | sed 's/^mysql=.*/mysql=mysql:8.4.11/')"
  [ "$status" -eq 1 ]
  [[ "$output" == *"mysql= entry"*"is not a <repo>:<tag>@sha256:<digest> reference"* ]]
  refute_logged_prefix "docker"
}

@test "a privileged image without a digest aborts the release before any docker call" {
  for key in binfmt buildkit; do
    release_with "$(images_lines | sed "s/^\($key=[^@]*\)@.*/\1/")"
    [ "$status" -eq 1 ]
    [[ "$output" == *"$key= entry"*"is not a <repo>:<tag>@sha256:<digest> reference"* ]]
  done
  refute_logged_prefix "docker"
}

@test "a missing images file aborts the release before any docker call" {
  rm "$REPO/images"
  run bash -c 'cd "$1" && source "$2" && CIRCLE_TAG=1.2.3 release' _ "$REPO" "$RELEASE_SCRIPT"
  [ "$status" -eq 1 ]
  [[ "$output" == *"images file has no tent= entry"* ]]
  refute_logged_prefix "docker"
}

# release_with_digest [kerghan-digest file content] - runs `release` with the
# steps after reading the digest replaced by loggers; without an argument there
# is no release/kerghan-digest at all.
release_with_digest() {
  rm -rf "$REPO/release"
  if [ $# -gt 0 ]; then
    mkdir -p "$REPO/release"
    printf '%s\n' "$1" >"$REPO/release/kerghan-digest"
  fi
  run env CIRCLE_TAG=1.2.3 DOCKER_ID_USER=someone DOCKER_HUB_USERNAME=user DOCKER_HUB_PASSWORD=secret \
    bash -c 'cd "$1" && source "$2" || exit 1
      save_images() { echo "save_images $*" >>"$STUB_LOG"; }
      build_push() { echo "build_push $*" >>"$STUB_LOG"; }
      smoke() { :; }
      promote() { :; }
      inspect() { :; }
      release' _ "$REPO" "$RELEASE_SCRIPT"
}

# assert_release_refuses_digest - the last release stopped on the kerghan digest.
assert_release_refuses_digest() {
  [ "$status" -eq 1 ]
  [[ "$output" == *"release/kerghan-digest has no valid kerghan= digest"* ]]
  [[ "$output" == *"written by the release-kerghan job"*"CircleCI workspace"* ]]
  [ ! -s "$STUB_LOG" ]
}

@test "release: passes the recorded kerghan digest to save_images and build_push" {
  release_with_digest "kerghan=$KERGHAN_DIGEST"
  [ "$status" -eq 0 ]
  assert_logged "save_images 1.2.3 $KERGHAN_DIGEST"
  assert_logged "build_push someone/kerghan-standalone 1.2.3 $KERGHAN_DIGEST"
}

@test "release: a missing kerghan digest file stops it before any docker command" {
  release_with_digest
  assert_release_refuses_digest
}

@test "release: an empty or malformed kerghan digest stops it before any docker command" {
  local bad

  for bad in "" "kerghan=" "kerghan=sha256:abc" "$KERGHAN_DIGEST" "online=$KERGHAN_DIGEST" \
    "kerghan=${KERGHAN_DIGEST}a" "kerghan=sha256:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" \
    "$(printf 'kerghan=%s\nkerghan=%s' "$KERGHAN_DIGEST" "$KERGHAN_DIGEST")"; do
    release_with_digest "$bad"
    assert_release_refuses_digest
  done
}

@test "no linux/arm64 entry: fails without pulling or saving" {
  run save_image arm64 only_amd64:1.0 x
  [ "$status" -eq 1 ]
  [[ "$output" == *"has no linux/arm64 manifest"* ]]
  refute_logged_prefix "docker pull"
  refute_logged_prefix "docker save"
}

@test "two matching entries: fails without pulling" {
  run save_image arm64 dup_arm64:1.0 x
  [ "$status" -eq 1 ]
  [[ "$output" == *"has several linux/arm64 manifests"* ]]
  refute_logged_prefix "docker pull"
}

@test "wrong local architecture: fails without saving" {
  export STUB_ARCH=amd64
  run save_image arm64 darthjee/kerghan:1.2.3 kerghan
  [ "$status" -eq 1 ]
  [[ "$output" == *"is amd64, expected arm64."* ]]
  refute_logged_prefix "docker save"
}

@test "build_push: records both pushed index digests from the metadata files" {
  run build_push darthjee/kerghan-standalone 1.2.3 "$KERGHAN_DIGEST"
  [ "$status" -eq 0 ]
  [ "$(cat "$REPO/release/standalone-digests")" = "$(printf 'online=%s\noffline=%s' "$ONLINE_DIGEST" "$OFFLINE_DIGEST")" ]
  [ "$(grep -c -- '--metadata-file' "$STUB_LOG")" -eq 2 ]
  grep -q -- '--target standalone -t darthjee/kerghan-standalone:1.2.3 --metadata-file .* --push' "$STUB_LOG"
  grep -q -- '--target standalone-offline -t darthjee/kerghan-standalone:1.2.3-offline --metadata-file .* --push' "$STUB_LOG"
}

@test "build_push: passes KERGHAN_DIGEST to both builds" {
  run build_push darthjee/kerghan-standalone 1.2.3 "$KERGHAN_DIGEST"
  [ "$status" -eq 0 ]
  [ "$(grep -c -- "^docker buildx build .* --build-arg KERGHAN_VERSION=1.2.3 --build-arg KERGHAN_DIGEST=$KERGHAN_DIGEST " "$STUB_LOG")" -eq 2 ]
}

@test "build_push: other digests are taken from the metadata files as they are" {
  export STUB_DIGEST_ONLINE=$D1 STUB_DIGEST_OFFLINE=$D2
  run build_push darthjee/kerghan-standalone 1.2.3 "$KERGHAN_DIGEST"
  [ "$status" -eq 0 ]
  [ "$(read_digest online)" = "$D1" ]
  [ "$(read_digest offline)" = "$D2" ]
}

# assert_bad_digest <variable> <value> - build_push fails on that metadata.
assert_bad_digest() {
  export "$1=$2"
  run build_push darthjee/kerghan-standalone 1.2.3 "$KERGHAN_DIGEST"
  [ "$status" -eq 1 ]
  [[ "$output" == *"holds no valid containerimage.digest"* ]]
  [ ! -e "$REPO/release/standalone-digests" ]
}

@test "build_push: a missing online digest fails the release before the offline build" {
  assert_bad_digest STUB_DIGEST_ONLINE missing
  ! grep -q -- '--target standalone-offline' "$STUB_LOG"
}

@test "build_push: a missing offline digest fails the release" {
  assert_bad_digest STUB_DIGEST_OFFLINE missing
}

@test "build_push: a malformed digest fails the release" {
  assert_bad_digest STUB_DIGEST_OFFLINE sha256:abc
  assert_bad_digest STUB_DIGEST_ONLINE "sha256:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
  assert_bad_digest STUB_DIGEST_ONLINE ""
}

# fake_smoke_test - a standalone/scripts/smoke_test.sh logging what it tests.
fake_smoke_test() {
  mkdir -p "$REPO/standalone/scripts"
  printf '#!/bin/sh\necho "smoke_test IMAGE=$IMAGE SKIP_BUILD=$SKIP_BUILD KERGHAN_VERSION=$KERGHAN_VERSION SMOKE_EXPECT_OFFLINE=$SMOKE_EXPECT_OFFLINE" >>"$STUB_LOG"\n' \
    >"$REPO/standalone/scripts/smoke_test.sh"
  chmod +x "$REPO/standalone/scripts/smoke_test.sh"
}

@test "smoke: pulls and tests the offline image by its index digest" {
  fake_smoke_test
  write_digests "$D1" "$D2"
  run smoke darthjee/kerghan-standalone 1.2.3
  [ "$status" -eq 0 ]
  assert_logged "docker pull --platform linux/amd64 darthjee/kerghan-standalone:1.2.3-offline@$D2"
  assert_logged "smoke_test IMAGE=darthjee/kerghan-standalone:1.2.3-offline@$D2 SKIP_BUILD=true KERGHAN_VERSION=1.2.3 SMOKE_EXPECT_OFFLINE=true"
}

@test "smoke: fails without a recorded offline digest" {
  fake_smoke_test
  run smoke darthjee/kerghan-standalone 1.2.3
  [ "$status" -eq 1 ]
  [[ "$output" == *"has no valid offline= digest"* ]]
  refute_logged_prefix "docker pull"
  refute_logged_prefix "smoke_test"
}

@test "inspect: prints both recorded digests" {
  write_digests "$D1" "$D2"
  STUB_MANIFESTS_DIR="$TEST_ROOT/manifests"
  mkdir -p "$STUB_MANIFESTS_DIR"
  for tag in 1.2.3 1.2.3-offline latest latest-offline; do
    echo '{}' >"$STUB_MANIFESTS_DIR/darthjee_kerghan-standalone_$tag.json"
  done
  run inspect darthjee/kerghan-standalone 1.2.3
  [ "$status" -eq 0 ]
  [[ "$output" == *"darthjee/kerghan-standalone:1.2.3  $D1"* ]]
  [[ "$output" == *"darthjee/kerghan-standalone:1.2.3-offline  $D2"* ]]
}

@test "sourcing runs nothing; executing with an unknown action prints usage" {
  [ ! -s "$STUB_LOG" ]
  run bash "$RELEASE_SCRIPT" bogus
  [ "$status" -eq 1 ]
  [[ "$output" == *"Usage:"* ]]
}
