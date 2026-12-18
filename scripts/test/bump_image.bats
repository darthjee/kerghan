#!/usr/bin/env bats
# scripts/bump_image.sh: pins every external image in `images` and syncs, checks
# and drift-checks the copies. docker is stubbed: no test touches the network.

bats_require_minimum_version 1.5.0
# Reuses teardown (removes TEST_ROOT) and the assert_ / refute_ helpers.
load helpers/setup

BUMP="$BATS_TEST_DIRNAME/../bump_image.sh"
FIXTURES="$BATS_TEST_DIRNAME/fixtures"

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/bump-image-test.XXXXXX")"
  STUB_BIN="$TEST_ROOT/bin"
  mkdir -p "$STUB_BIN" "$TEST_ROOT/manifests"
  cp "$BATS_TEST_DIRNAME/stubs/docker" "$STUB_BIN/"
  chmod +x "$STUB_BIN"/*
  export PATH="$STUB_BIN:$PATH"
  export STUB_LOG="$TEST_ROOT/stub.log"
  : >"$STUB_LOG"
  export STUB_MANIFESTS_DIR="$TEST_ROOT/manifests"
  export ROOT="$TEST_ROOT/repo"
  write_tree "$ROOT"
}

# digest <hex char> - a well-formed digest made of that character.
digest() {
  printf 'sha256:%064d' 0 | tr 0 "$1"
}

# index <repo:tag> <digest> [arch...] - a manifest index fixture for the linux
# platforms (amd64 and arm64 by default), with an unknown/unknown attestation.
index() {
  local ref=$1
  local d=$2
  local manifests=""
  local arch

  shift 2
  [ $# -gt 0 ] || set -- amd64 arm64
  for arch in "$@"; do
    manifests="$manifests{\"digest\":\"$(digest 0)\",\"platform\":{\"os\":\"linux\",\"architecture\":\"$arch\"}},"
  done
  printf '{"digest":"%s","manifests":[%s{"digest":"%s","platform":{"os":"unknown","architecture":"unknown"}}]}\n' \
    "$d" "$manifests" "$(digest 0)" >"$STUB_MANIFESTS_DIR/$(echo "$ref" | tr '/:' '__').json"
}

# fixture <repo:tag> <fixtures file> - answers <repo:tag> with a shared fixture.
fixture() {
  cp "$FIXTURES/$2" "$STUB_MANIFESTS_DIR/$(echo "$1" | tr '/:' '__').json"
}

# write_tree <dir> - a consistent fixture repository. The pins default to the
# values below; a test overrides them through TENT / TENT_D and friends to build
# the tree it expects.
write_tree() {
  local dir=$1
  local tent=${TENT:-darthjee/tent:9.1.0@$(digest 1)}
  local tent_tag=${tent%@*}
  local tent_test=darthjee/tent-test:9.1.0@$(digest 2)
  local mysql=${MYSQL:-mysql:8.4.11@$(digest 3)}
  local mysql_tag=${mysql%@*}
  local legacy=mysql:9.3.0@$(digest 4)
  local docker_cli=docker:27.5.1-cli@$(digest 5)
  local vault=darthjee/vault:0.4.0@$(digest 6)
  local bats=${BATS_PIN:-bats/bats:1.11.0@$(digest 7)}
  local binfmt=tonistiigi/binfmt:qemu-v10.0.4-56@$(digest 8)
  local node=darthjee/node:0.3.0@$(digest 9)
  local ci_node=darthjee/circleci_node:0.3.0@$(digest a)
  local executor=${EXECUTOR:-darthjee/circleci_node:0.2.1@$(digest b)}
  local alpine=${ALPINE:-alpine:3.20.1@$(digest c)}
  local bash_pin=bash:3.2@$(digest d)
  local cli=circleci/circleci-cli:1.0.50849-alpine@$(digest e)
  local phpmyadmin=phpmyadmin:5.2.3@$(digest 0)

  mkdir -p "$dir/.circleci" "$dir/.claude/agents" "$dir/bin" "$dir/dockerfiles/base" \
    "$dir/dockerfiles/kerghan_standalone" "$dir/standalone/scripts" \
    "$dir/docs/agents/architecture" "$dir/docs/agents/issues" "$dir/docs/agents/standalone"

  cat >"$dir/images" <<EOF
tent=$tent
tent-test=$tent_test
mysql=$mysql
mysql-legacy=$legacy
docker-cli=$docker_cli
vault=$vault
bats=$bats
binfmt=$binfmt
node=$node
circleci-node=$ci_node
circleci-node-executor=$executor
alpine=$alpine
bash=$bash_pin
circleci-cli=$cli
phpmyadmin=$phpmyadmin
EOF

  cat >"$dir/docker-compose.yml" <<EOF
services:
  kerghan_mysql:
    image: $mysql
    environment:
      MYSQL_HOST: mysql
  mysql:
    image: $legacy
    links:
      - kerghan_mysql:mysql
      - mysql:mysql_test
    volumes:
      - ./docker_volumes/mysql_data:/var/lib/mysql
      - /var/run/docker.sock:/var/run/docker.sock
  kerghan_proxy:
    image: $tent
  proxy_tests:
    image: $tent_test
  suite:
    image: $bats
  circleci:
    image: $cli
  bats_bash32:
    image: kerghan_bats_bash32
  own:
    image: darthjee/kerghan-base:0.1.2
EOF

  cat >"$dir/.circleci/config.yml" <<EOF
jobs:
  tests:
    # runs against a $mysql_tag service container
    docker:
      - image: $executor
      - image: $mysql
    steps:
      - run:
          command: bash <(curl -Ls https://example.test/get.sh) final
  upload:
    docker:
      - image: $tent
  bash32:
    docker:
      - image: $bash_pin
EOF

  cat >"$dir/dockerfiles/base/Dockerfile" <<EOF
# The $tent_tag runtime, see darthjee/node
ARG NODE_IMAGE=$node
ARG CIRCLECI_NODE_IMAGE=$ci_node
ARG BASE_IMAGE=node
FROM \${NODE_IMAGE} AS base
EOF

  cat >"$dir/dockerfiles/kerghan_standalone/Dockerfile" <<EOF
# syntax=docker/dockerfile:1
FROM $vault AS standalone
RUN echo darthjee/tent is read from the images file
EOF
  echo 'darthjee/tent:0.0.1' >"$dir/dockerfiles/kerghan_standalone/Dockerfile.dockerignore"

  cat >"$dir/bin/release.sh" <<EOF
#!/bin/bash
# privileged helper ($binfmt)
docker run --privileged --rm $binfmt --install all
docker buildx create --use
chown mysql:mysql /tmp/x
echo "connect to mysql:3306, then cannot select the darthjee/tent image"
LOGS_IMAGE=$docker_cli
VAULT_IMAGE="\${VAULT_IMAGE:-$vault}"
EOF

  cat >"$dir/standalone/scripts/smoke_test.sh" <<EOF
#!/bin/bash
docker run --rm $alpine sh -c 'head -c 32 /dev/urandom | base64'
EOF

  cat >"$dir/README.md" <<EOF
Runs on \`$mysql_tag\` and \`${legacy%@*}\`, behind darthjee/tent.
See https://github.com/darthjee/tent and darthjee/tent:latest or darthjee/tent:9.9.9-arm64.
Ends a sentence with $tent_tag.
EOF

  cat >"$dir/.claude/agents/infra.md" <<EOF
| \`kerghan_proxy\` | \`$tent_tag\` | 3000 |
| both | \`$tent_tag\` and \`${tent_test%@*}\` |
| executors | \`${executor%@*}\`, \`${ci_node%@*}\`, \`${bats%@*}\`, \`${alpine%@*}\` |
EOF

  cat >"$dir/docs/agents/standalone/inner-stack.md" <<EOF
TENT_IMAGE=$tent_tag
EOF

  echo 'Verified in the `darthjee/tent:9.1.0` image.' >"$dir/docs/agents/architecture/security.md"
  echo 'Back then: darthjee/tent:8.0.0 and mysql:8.0.0.' >"$dir/docs/agents/issues/1-old.md"
}

# snapshot - keeps a copy of the fixture tree for assert_unchanged.
snapshot() {
  cp -R "$ROOT" "$TEST_ROOT/snapshot"
}

assert_unchanged() {
  diff -r "$TEST_ROOT/snapshot" "$ROOT"
}

# edit <file> <sed-expression> - edits a file by hand, bypassing the script.
edit() {
  sed -e "$2" "$ROOT/$1" >"$TEST_ROOT/edit"
  cat "$TEST_ROOT/edit" >"$ROOT/$1"
}

# append <file> <line>
append() {
  printf '%s\n' "$2" >>"$ROOT/$1"
}

bump() {
  run bash "$BUMP" "$@"
}

# assert_check_fails <expected output...>
assert_check_fails() {
  local expected

  bump --check
  [ "$status" -eq 1 ]
  for expected in "$@"; do
    assert_output_contains "$expected"
  done
}

@test "bump rewrites the pins line, every code copy and every prose tag, nothing else" {
  index darthjee/tent:9.4.0 "$(digest f)"
  TENT="darthjee/tent:9.4.0@$(digest f)" write_tree "$TEST_ROOT/expected"
  bump tent 9.4.0
  [ "$status" -eq 0 ]
  diff -r "$TEST_ROOT/expected" "$ROOT"
}

@test "bump resolves the new tag through buildx imagetools" {
  index darthjee/tent:9.4.0 "$(digest f)"
  bump tent 9.4.0
  [ "$status" -eq 0 ]
  assert_logged "docker buildx imagetools inspect darthjee/tent:9.4.0 --format {{json .Manifest}}"
}

@test "bump leaves latest, suffixed tags, security.md and issues untouched" {
  append docker-compose.yml '    image: darthjee/tent:latest'
  append docker-compose.yml '    image: darthjee/tent:9.9.9-arm64'
  index darthjee/tent:9.4.0 "$(digest f)"
  bump tent 9.4.0
  [ "$status" -eq 0 ]
  grep -qxF '    image: darthjee/tent:latest' "$ROOT/docker-compose.yml"
  grep -qxF '    image: darthjee/tent:9.9.9-arm64' "$ROOT/docker-compose.yml"
  grep -qF 'darthjee/tent:latest or darthjee/tent:9.9.9-arm64.' "$ROOT/README.md"
  grep -qF 'darthjee/tent:9.1.0' "$ROOT/docs/agents/architecture/security.md"
  grep -qF 'darthjee/tent:8.0.0' "$ROOT/docs/agents/issues/1-old.md"
  grep -qF "darthjee/tent-test:9.1.0@$(digest 2)" "$ROOT/docker-compose.yml"
}

@test "bump pins unpinned copies and heals stale ones of a single-key repository" {
  append docker-compose.yml '    image: darthjee/tent:9.1.0'
  append docker-compose.yml "    image: darthjee/tent:8.10.1@$(digest 0)"
  append .claude/agents/infra.md 'stale darthjee/tent:8.10.1'
  index darthjee/tent:9.4.0 "$(digest f)"
  bump tent 9.4.0
  [ "$status" -eq 0 ]
  [ "$(grep -cxF "    image: darthjee/tent:9.4.0@$(digest f)" "$ROOT/docker-compose.yml")" -eq 3 ]
  grep -qxF 'stale darthjee/tent:9.4.0' "$ROOT/.claude/agents/infra.md"
  bump --check
  [ "$status" -eq 0 ]
}

@test "bump replaces a floating tag copy with the exact pin" {
  append bin/release.sh 'docker run --rm alpine:3 true'
  index alpine:3.20.1 "$(digest c)"
  bump alpine
  [ "$status" -eq 0 ]
  grep -qxF "docker run --rm alpine:3.20.1@$(digest c) true" "$ROOT/bin/release.sh"
}

@test "bump handles tags with a v and a numeric suffix" {
  index tonistiigi/binfmt:qemu-v10.2.3-68 "$(digest f)"
  bump binfmt qemu-v10.2.3-68
  [ "$status" -eq 0 ]
  grep -qxF "docker run --privileged --rm tonistiigi/binfmt:qemu-v10.2.3-68@$(digest f) --install all" "$ROOT/bin/release.sh"
  grep -qxF "# privileged helper (tonistiigi/binfmt:qemu-v10.2.3-68)" "$ROOT/bin/release.sh"
}

@test "bumping a key of a shared repository never touches the sibling's copies" {
  index mysql:8.4.12 "$(digest f)"
  MYSQL="mysql:8.4.12@$(digest f)" write_tree "$TEST_ROOT/expected"
  bump mysql 8.4.12
  [ "$status" -eq 0 ]
  diff -r "$TEST_ROOT/expected" "$ROOT"
}

@test "the circleci_node executor and base keys move independently" {
  index darthjee/circleci_node:0.2.2 "$(digest f)"
  EXECUTOR="darthjee/circleci_node:0.2.2@$(digest f)" write_tree "$TEST_ROOT/expected"
  bump circleci-node-executor 0.2.2
  [ "$status" -eq 0 ]
  diff -r "$TEST_ROOT/expected" "$ROOT"
}

@test "bump refuses a tag already pinned by a sibling key, writing nothing" {
  index darthjee/circleci_node:0.3.0 "$(digest f)"
  snapshot
  bump circleci-node-executor 0.3.0
  [ "$status" -eq 1 ]
  assert_output_contains "circleci-node already pins darthjee/circleci_node:0.3.0"
  assert_unchanged
}

@test "refresh re-resolves the current tag and keeps the prose" {
  index darthjee/tent:9.1.0 "$(digest f)"
  TENT="darthjee/tent:9.1.0@$(digest f)" write_tree "$TEST_ROOT/expected"
  bump tent
  [ "$status" -eq 0 ]
  diff -r "$TEST_ROOT/expected" "$ROOT"
}

@test "refresh of an unchanged tag writes nothing" {
  index darthjee/tent:9.1.0 "$(digest 1)"
  snapshot
  bump tent
  [ "$status" -eq 0 ]
  assert_unchanged
}

@test "a pins line without a digest is filled in" {
  edit images "s|^tent=.*|tent=darthjee/tent:9.1.0|"
  index darthjee/tent:9.1.0 "$(digest 1)"
  bump tent
  [ "$status" -eq 0 ]
  grep -qxF "tent=darthjee/tent:9.1.0@$(digest 1)" "$ROOT/images"
}

@test "a single-manifest tag pins the manifest digest" {
  fixture bats/bats:1.12.0 single_platform_1.0.json
  BATS_PIN="bats/bats:1.12.0@$(digest 5)" write_tree "$TEST_ROOT/expected"
  bump bats 1.12.0
  [ "$status" -eq 0 ]
  diff -r "$TEST_ROOT/expected" "$ROOT"
}

@test "an index without both platforms is accepted for a CI-only key" {
  fixture bats/bats:1.12.0 only_amd64_1.0.json
  bump bats 1.12.0
  [ "$status" -eq 0 ]
  grep -qxF "bats=bats/bats:1.12.0@$(digest f)" "$ROOT/images"
}

# assert_guard_refuses <fixtures file or empty for a missing tag>
assert_guard_refuses() {
  local key

  snapshot
  for key in tent mysql mysql-legacy docker-cli vault phpmyadmin; do
    if [ -n "$1" ]; then
      fixture "$(sed -n "s/^$key=\([^@]*\):[^:@]*@.*/\1/p" "$ROOT/images"):1.0.0" "$1"
    fi
    bump "$key" 1.0.0
    [ "$status" -eq 1 ]
    if [ -n "$1" ]; then
      assert_output_contains "must be a multi-arch tag with linux/amd64 and linux/arm64 manifests"
    else
      assert_output_contains "cannot inspect"
    fi
    assert_unchanged
  done
}

@test "guarded keys refuse a single-platform manifest, writing nothing" {
  assert_guard_refuses single_platform_1.0.json
}

@test "guarded keys refuse an amd64-only index, writing nothing" {
  assert_guard_refuses only_amd64_1.0.json
}

@test "guarded keys refuse a missing tag, writing nothing" {
  assert_guard_refuses ""
}

@test "attestations do not count as a platform" {
  index darthjee/tent:9.4.0 "$(digest f)" amd64
  snapshot
  bump tent 9.4.0
  [ "$status" -eq 1 ]
  assert_unchanged
}

@test "guarded keys accept an arm64 variant" {
  fixture mysql:8.4.11 mysql_8.4.11.json
  bump mysql
  [ "$status" -eq 0 ]
  grep -qxF "mysql=mysql:8.4.11@$(digest e)" "$ROOT/images"
}

@test "an unknown key, a bad tag or bad arguments write nothing" {
  snapshot
  bump nope 1.0
  [ "$status" -eq 1 ]
  assert_output_contains "images has no nope= line"
  bump tent 'v1 2'
  [ "$status" -eq 1 ]
  assert_output_contains "not a valid image tag"
  bump tent 1.0 2.0
  [ "$status" -eq 1 ]
  bump --check extra
  [ "$status" -eq 1 ]
  bump
  [ "$status" -eq 1 ]
  assert_output_contains "Usage:"
  assert_unchanged
  refute_logged_prefix "docker"
}

@test "bump fails without an images file" {
  rm "$ROOT/images"
  bump tent 9.4.0
  [ "$status" -eq 1 ]
  assert_output_contains "images not found"
}

@test "bump keeps the file mode and a missing final newline, leaving no temp file" {
  chmod 755 "$ROOT/bin/release.sh"
  printf 'FROM darthjee/tent:9.1.0@%s' "$(digest 1)" >"$ROOT/dockerfiles/base/Extra"
  index darthjee/tent:9.4.0 "$(digest f)"
  bump tent 9.4.0
  [ "$status" -eq 0 ]
  [ -x "$ROOT/bin/release.sh" ]
  [ "$(cat "$ROOT/dockerfiles/base/Extra")" = "FROM darthjee/tent:9.4.0@$(digest f)" ]
  [ -n "$(tail -c 1 "$ROOT/dockerfiles/base/Extra")" ]
  [ -z "$(find "$ROOT" -name '*.tmp')" ]
}

@test "--check passes on a synced tree, calling docker never and writing nothing" {
  snapshot
  bump --check
  [ "$status" -eq 0 ]
  assert_output_contains "Every pin in images is well-formed and every copy matches."
  [ ! -s "$STUB_LOG" ]
  assert_unchanged
}

@test "--check passes after a bump" {
  index darthjee/tent:9.4.0 "$(digest f)"
  bump tent 9.4.0
  [ "$status" -eq 0 ]
  bump --check
  [ "$status" -eq 0 ]
}

@test "--check names the file and line of a differing code copy, calling no docker" {
  edit docker-compose.yml "s|^    image: darthjee/tent:9.1.0@.*|    image: darthjee/tent:9.1.0@$(digest 0)|"
  assert_check_fails "docker-compose.yml:15: code copy darthjee/tent:9.1.0@$(digest 0) differs from tent=darthjee/tent:9.1.0"
  [ ! -s "$STUB_LOG" ]
}

@test "--check fails on a code copy with another tag, even with a pinned digest" {
  edit docker-compose.yml "s|darthjee/tent:9.1.0@|darthjee/tent:9.0.0@|"
  assert_check_fails "docker-compose.yml:15: code copy darthjee/tent:9.0.0@"
}

@test "--check fails on a copy matching neither key of a shared repository" {
  edit docker-compose.yml "s|mysql:8.4.11@|mysql:8.4.10@|"
  append README.md 'old mysql:8.0.1'
  assert_check_fails "docker-compose.yml:3: code copy mysql:8.4.10@" \
    "differs from mysql=mysql:8.4.11, mysql-legacy=mysql:9.3.0" \
    "README.md:4: prose copy mysql:8.0.1 differs"
}

@test "--check fails on a shared repository copy carrying the sibling's digest" {
  edit docker-compose.yml "s|mysql:8.4.11@.*|mysql:8.4.11@$(digest 4)|"
  assert_check_fails "docker-compose.yml:3: code copy mysql:8.4.11@"
}

@test "--check fails on a differing prose tag, in docs and in code comments" {
  edit .claude/agents/infra.md '1s#darthjee/tent:9.1.0#darthjee/tent:9.0.0#'
  edit docs/agents/standalone/inner-stack.md 's|9.1.0|9.0.0|'
  edit .circleci/config.yml 's|# runs against a mysql:8.4.11|# runs against a mysql:8.4.10|'
  assert_check_fails ".claude/agents/infra.md:1: prose copy darthjee/tent:9.0.0 differs" \
    "docs/agents/standalone/inner-stack.md:1: prose copy darthjee/tent:9.0.0 differs" \
    ".circleci/config.yml:3: prose copy mysql:8.4.10 differs"
  [[ "$output" != *"security.md"* ]]
  [[ "$output" != *"issues/"* ]]
}

@test "--check fails on malformed pins lines" {
  edit images "s|^tent=.*|tent=darthjee/tent:9.1.0|"
  edit images "s|^bats=.*|bats=bats/bats:1.11.0@sha256:abc|"
  append images 'broken line'
  assert_check_fails "images:1: malformed pin" "images:7: malformed pin" "images:16: malformed pin 'broken line'"
}

@test "--check fails on duplicated keys and on two keys pinning one tag" {
  append images "alpine=alpine:3.21.0@$(digest c)"
  append images "again=darthjee/tent:9.1.0@$(digest 0)"
  assert_check_fails "images:16: duplicated key alpine" \
    "images:17: darthjee/tent:9.1.0 is already pinned by another key"
}

@test "--check fails on an unpinned tagged reference in code" {
  append docker-compose.yml '    image: darthjee/tent:9.1.0'
  append docker-compose.yml '    image: darthjee/tent:latest'
  append .circleci/config.yml '      - image: bash:3.2'
  append bin/release.sh 'docker image inspect mysql:9.3.0'
  append bin/release.sh 'TENT_IMAGE="darthjee/tent:$tent_version"'
  assert_check_fails "docker-compose.yml:26: unpinned reference darthjee/tent:9.1.0" \
    "docker-compose.yml:27: unpinned reference darthjee/tent:latest" \
    ".circleci/config.yml:16: unpinned reference bash:3.2" \
    "bin/release.sh:9: unpinned reference mysql:9.3.0" \
    "bin/release.sh:10: unpinned reference darthjee/tent with a variable tag"
}

@test "--check fails on an untagged reference in an image position" {
  append docker-compose.yml '    image: mysql'
  append docker-compose.yml '    image: "tonistiigi/binfmt"'
  append dockerfiles/base/Dockerfile 'FROM --platform=$BUILDPLATFORM alpine AS other'
  append bin/release.sh 'docker run --privileged --rm tonistiigi/binfmt --install all'
  append bin/release.sh 'docker run -d --name x -v "$PWD:/repo" --entrypoint sh bash -c true'
  append bin/release.sh 'docker run --privileged \'
  append bin/release.sh '  --rm tonistiigi/binfmt --install all'
  append bin/release.sh '        --build-arg "BASE_IMAGE=darthjee/node"'
  append bin/release.sh 'docker pull docker'
  assert_check_fails "docker-compose.yml:26: unpinned reference mysql (no tag nor digest" \
    "docker-compose.yml:27: unpinned reference tonistiigi/binfmt (no tag" \
    "dockerfiles/base/Dockerfile:6: unpinned reference alpine (no tag" \
    "bin/release.sh:9: unpinned reference tonistiigi/binfmt (no tag" \
    "bin/release.sh:10: unpinned reference bash (no tag" \
    "bin/release.sh:12: unpinned reference tonistiigi/binfmt (no tag" \
    "bin/release.sh:13: unpinned reference darthjee/node (no tag" \
    "bin/release.sh:14: unpinned reference docker (no tag"
  [[ "$output" == *"8 pin problem(s)"* ]]
}

@test "--check ignores service names, commands, ports, users and other repositories" {
  append bin/release.sh 'docker compose run mysql bash'
  append bin/release.sh 'docker run --rm "$IMAGE" bash -c "mysql -h mysql"'
  append bin/release.sh 'docker-compose run --rm docker'
  append bin/release.sh 'ssh docker:docker@host; echo node:20 circleci_node'
  append docker-compose.yml '    command: mysqladmin ping -h mysql:3306'
  append bin/release.sh 'echo darthjee/navi-hey-client:latest'
  append .circleci/config.yml '      - image: cimg/base:stable'
  bump --check
  [ "$status" -eq 0 ]
}

@test "--check fails on a digest-only reference and on an unlisted pinned image" {
  append docker-compose.yml "    image: mysql@$(digest 3)"
  append docker-compose.yml "    image: redis:7.0.0@$(digest 3)"
  assert_check_fails "docker-compose.yml:26: digest-only reference mysql" \
    "docker-compose.yml:27: pinned reference to redis, which has no line in images"
}

@test "--check covers new compose files, scripts and Dockerfiles" {
  mkdir -p "$ROOT/dockerfiles/new" "$ROOT/standalone/vault" "$ROOT/standalone/scripts/probe"
  echo 'FROM bash:3.2' >"$ROOT/dockerfiles/new/Dockerfile"
  echo '    image: mysql:9.3.0' >"$ROOT/standalone/vault/docker-compose.yml"
  echo '    image: alpine:3' >"$ROOT/standalone/scripts/probe/docker-compose.yml"
  echo 'VAULT_IMAGE="${VAULT_IMAGE:-darthjee/vault:0.4.0}"' >"$ROOT/standalone/scripts/verify.sh"
  assert_check_fails "dockerfiles/new/Dockerfile:1: unpinned reference bash:3.2" \
    "standalone/vault/docker-compose.yml:1: unpinned reference mysql:9.3.0" \
    "standalone/scripts/probe/docker-compose.yml:1: unpinned reference alpine:3" \
    "standalone/scripts/verify.sh:1: unpinned reference darthjee/vault:0.4.0"
}

@test "--check reports a pinned repository spelled with a Docker Hub prefix, with a digest or not" {
  append docker-compose.yml '    image: docker.io/darthjee/tent:9.1.0'
  append docker-compose.yml "    image: docker.io/library/mysql:8.4.11@$(digest 3)"
  append docker-compose.yml '    image: library/bash:3.2'
  append docker-compose.yml '    image: index.docker.io/darthjee/tent:9.1.0'
  append docker-compose.yml '    image: "registry-1.docker.io/library/mysql"'
  append docker-compose.yml "    image: registry.hub.docker.com/darthjee/tent@$(digest 1)"
  append bin/release.sh 'docker run --privileged docker.io/tonistiigi/binfmt'
  append bin/release.sh 'LOGS_IMAGE=docker.io/library/docker:$version'
  append bin/release.sh 'docker pull docker.io/bash'
  assert_check_fails \
    "docker-compose.yml:26: unpinned reference docker.io/darthjee/tent:9.1.0 (write it as darthjee/tent:9.1.0@sha256:<digest>" \
    "docker-compose.yml:27: non-canonical reference docker.io/library/mysql:8.4.11@$(digest 3) (write it without the Docker Hub prefix" \
    "docker-compose.yml:28: unpinned reference library/bash:3.2 (write it as bash:3.2@sha256:<digest>" \
    "docker-compose.yml:29: unpinned reference index.docker.io/darthjee/tent:9.1.0" \
    "docker-compose.yml:30: unpinned reference registry-1.docker.io/library/mysql (no tag nor digest" \
    "docker-compose.yml:31: digest-only reference registry.hub.docker.com/darthjee/tent" \
    "bin/release.sh:9: unpinned reference docker.io/tonistiigi/binfmt (no tag nor digest" \
    "bin/release.sh:10: unpinned reference docker.io/library/docker with a variable tag" \
    "bin/release.sh:11: unpinned reference docker.io/bash (no tag nor digest"
  [[ "$output" == *"9 pin problem(s)"* ]]
}

@test "--check ignores URLs and paths that only look like a Docker Hub spelling" {
  append bin/release.sh 'curl https://index.docker.io/v2/library/mysql/tags/list'
  append bin/release.sh 'echo mydocker.io/darthjee/tent:9.1.0 /usr/lib/library/bash:3.2'
  append bin/release.sh 'apt-get install -y docker.io'
  append bin/release.sh '# comments may say docker.io/library/mysql:8.4.11'
  bump --check
  [ "$status" -eq 0 ]
}

@test "bump leaves a Docker Hub spelling for --check to report" {
  append docker-compose.yml '    image: docker.io/darthjee/tent:9.1.0'
  index darthjee/tent:9.4.0 "$(digest f)"
  bump tent 9.4.0
  [ "$status" -eq 0 ]
  grep -qxF '    image: docker.io/darthjee/tent:9.1.0' "$ROOT/docker-compose.yml"
  assert_check_fails "docker-compose.yml:26: unpinned reference docker.io/darthjee/tent:9.1.0"
}

@test "--check treats COPY --from= and RUN --mount from= as image positions" {
  local file=dockerfiles/base/Dockerfile

  append "$file" 'COPY --from=tonistiigi/binfmt /usr/bin/x /x'
  append "$file" 'COPY --chown=node:node --from=docker /x /x'
  append "$file" 'RUN --mount=type=bind,from=bash,target=/b true'
  append "$file" 'RUN --network=none --mount=from=darthjee/tent,target=/t \'
  append "$file" '  true'
  append "$file" 'RUN --mount=type=cache,target=/c \'
  append "$file" '  --mount=type=bind,from=mysql,target=/m true'
  append "$file" 'COPY --from=docker.io/library/alpine /x /x'
  append "$file" 'COPY --from=alpine:3.20.1 /x /x'
  assert_check_fails "$file:6: unpinned reference tonistiigi/binfmt (no tag" \
    "$file:7: unpinned reference docker (no tag" \
    "$file:8: unpinned reference bash (no tag" \
    "$file:9: unpinned reference darthjee/tent (no tag" \
    "$file:12: unpinned reference mysql (no tag" \
    "$file:13: unpinned reference docker.io/library/alpine (no tag" \
    "$file:14: unpinned reference alpine:3.20.1 (expected"
  [[ "$output" == *"7 pin problem(s)"* ]]
}

@test "--check accepts an earlier build stage named like a pinned repository" {
  local file=dockerfiles/base/Dockerfile

  append "$file" "FROM alpine:3.20.1@$(digest c) AS alpine"
  append "$file" 'FROM alpine AS other'
  append "$file" 'COPY --from=alpine /x /x'
  append "$file" 'RUN --mount=type=bind,from=alpine,target=/a true'
  bump --check
  [ "$status" -eq 0 ]
}

@test "--check reports a stage that takes its name from the unpinned image it builds on" {
  append dockerfiles/base/Dockerfile 'FROM alpine AS alpine'
  assert_check_fails "dockerfiles/base/Dockerfile:6: unpinned reference alpine (no tag"
  [[ "$output" == *"1 pin problem(s)"* ]]
}

@test "--check reports an unlisted image on image:, FROM and --from= lines" {
  local file=dockerfiles/base/Dockerfile

  append docker-compose.yml '    image: redis:7.0.0'
  append docker-compose.yml '    image: "ghcr.io/acme/tool"'
  append docker-compose.yml '    image: ${CACHE_IMAGE:-memcached:1.6}'
  append docker-compose.yml '    image: docker.io/library/postgres:17   # a comment'
  append docker-compose.yml '    image: darthjee/kerghan-new:${VERSION}'
  append .circleci/config.yml '      - image: cimg/base:current'
  append .circleci/config.yml '      image: ubuntu-2404:current'
  append "$file" 'FROM --platform=$BUILDPLATFORM golang:1.22 AS go'
  append "$file" 'from nginx'
  append "$file" 'COPY --from=ghcr.io/acme/tool:1 /x /x'
  append "$file" 'RUN --mount=type=bind,from=busybox,target=/b true'
  append "$file" 'FROM \'
  append "$file" '  # why this image'
  append "$file" '  rust:1 AS rust'
  assert_check_fails "docker-compose.yml:26: unlisted image redis:7.0.0 (pin it in images" \
    "docker-compose.yml:27: unlisted image ghcr.io/acme/tool" \
    "docker-compose.yml:28: unlisted image memcached:1.6" \
    "docker-compose.yml:29: unlisted image docker.io/library/postgres:17" \
    'docker-compose.yml:30: unlisted image darthjee/kerghan-new:${VERSION}' \
    ".circleci/config.yml:16: unlisted image cimg/base:current" \
    ".circleci/config.yml:17: unlisted image ubuntu-2404:current" \
    "$file:6: unlisted image golang:1.22" \
    "$file:7: unlisted image nginx" \
    "$file:8: unlisted image ghcr.io/acme/tool:1" \
    "$file:9: unlisted image busybox" \
    "$file:12: unlisted image rust:1"
  [[ "$output" == *"12 pin problem(s)"* ]]
  [ ! -s "$STUB_LOG" ]
}

@test "--check accepts allowlisted images, stages, scratch, variables and parameters" {
  local file=dockerfiles/base/Dockerfile

  append docker-compose.yml '    image: phpmyadmin/phpmyadmin'
  append docker-compose.yml '    image: darthjee/dev_kerghan   # local tag only'
  append docker-compose.yml '    image: darthjee/kerghan:${KERGHAN_VERSION}'
  append docker-compose.yml '    image: ${TENT_IMAGE}'
  append docker-compose.yml '    image: "${TOOL_IMAGE:-${OTHER_IMAGE}}"'
  append docker-compose.yml '    image: $REGISTRY/tool:1'
  append docker-compose.yml '    image: &suite kerghan_scripts_tests'
  append docker-compose.yml '    image: *suite'
  append .circleci/config.yml '      image: ubuntu-2204:current'
  append .circleci/config.yml '      image:'
  append .circleci/config.yml '      - image: << parameters.image >>'
  append .circleci/config.yml '      - image: acme/<< parameters.name >>:1'
  append .circleci/config.yml '          image: [kerghan-base, vite_kerghan-base]'
  append "$file" 'FROM scratch AS empty'
  append "$file" 'FROM darthjee/production_kerghan-base:${BASE_VERSION}-arm64 AS base-arm64'
  append "$file" 'FROM base-${TARGETARCH:-amd64} as Selected'
  append "$file" 'FROM selected AS last'
  append "$file" 'COPY --from=empty / /'
  append "$file" 'COPY --from=0 /x /x'
  append "$file" 'RUN --mount=type=bind,from=last,target=/l true'
  append "$file" 'RUN tool --from=nowhere'
  bump --check
  [ "$status" -eq 0 ]
}

# The documented limit: only image:, FROM and --from= lines reveal a new image.
@test "--check does not see an unlisted tag-only image outside those lines" {
  append bin/release.sh 'docker run --rm redis:7.0.0 true'
  append bin/release.sh 'CACHE_IMAGE=redis:7.0.0'
  bump --check
  [ "$status" -eq 0 ]
}

# resolve_all - fixtures answering every pin of the tree with its own digest.
resolve_all() {
  local value

  for value in $(sed 's/^[^=]*=//' "$ROOT/images"); do
    index "${value%@*}" "${value#*@}"
  done
}

@test "--drift passes when every pin matches its tag, writing nothing" {
  resolve_all
  snapshot
  bump --drift
  [ "$status" -eq 0 ]
  assert_output_contains "Every pin matches its tag."
  [ "$(grep -c '^docker buildx imagetools inspect' "$STUB_LOG")" -eq 15 ]
  assert_unchanged
}

@test "--drift lists exactly the stale keys, writing nothing" {
  resolve_all
  index mysql:8.4.11 "$(digest f)"
  index alpine:3.20.1 "$(digest 0)"
  snapshot
  bump --drift
  [ "$status" -eq 1 ]
  assert_output_contains "mysql: pinned $(digest 3), tag now $(digest f)"
  assert_output_contains "alpine: pinned $(digest c), tag now $(digest 0)"
  [ "$(echo "$output" | grep -c ': pinned ')" -eq 2 ]
  assert_unchanged
}

@test "--drift reports an unresolvable tag and goes on" {
  resolve_all
  rm "$STUB_MANIFESTS_DIR/darthjee_tent_9.1.0.json"
  index alpine:3.20.1 "$(digest 0)"
  bump --drift
  [ "$status" -eq 1 ]
  assert_output_contains "tent: cannot resolve darthjee/tent:9.1.0"
  assert_output_contains "alpine: pinned"
}
