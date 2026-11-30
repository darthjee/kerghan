#!/usr/bin/env bats
# scripts/bump_vault.sh: delegates the vault image pin to scripts/bump_image.sh and
# edits the Vault CLI version. docker is stubbed: no test touches the network.

bats_require_minimum_version 1.5.0
# Reuses teardown (removes TEST_ROOT) and the assert_ / refute_ helpers.
load helpers/setup

BUMP="$BATS_TEST_DIRNAME/../bump_vault.sh"
D1=sha256:1111111111111111111111111111111111111111111111111111111111111111
D2=sha256:2222222222222222222222222222222222222222222222222222222222222222

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/bump-vault-test.XXXXXX")"
  STUB_BIN="$TEST_ROOT/bin"
  mkdir -p "$STUB_BIN" "$TEST_ROOT/manifests"
  cp "$BATS_TEST_DIRNAME/stubs/docker" "$STUB_BIN/"
  chmod +x "$STUB_BIN"/*
  export PATH="$STUB_BIN:$PATH"
  export STUB_LOG="$TEST_ROOT/stub.log"
  : >"$STUB_LOG"
  export STUB_MANIFESTS_DIR="$TEST_ROOT/manifests"
  export ROOT="$TEST_ROOT/repo"
  write_tree "$ROOT" 9.1.0 "$D1"
}

# write_tree <dir> <version> <digest> - a fixture repository pinning that Vault.
write_tree() {
  local dir=$1
  local v=$2
  local vault="darthjee/vault:$v@$3"

  mkdir -p "$dir/dockerfiles/kerghan_standalone" "$dir/standalone/scripts" \
    "$dir/docs/agents/standalone"

  echo "vault=$vault" >"$dir/images"
  echo "FROM $vault AS standalone" >"$dir/dockerfiles/kerghan_standalone/Dockerfile"
  echo "VAULT_IMAGE=\"\${VAULT_IMAGE:-$vault}\"" >"$dir/standalone/scripts/verify.sh"
  cat >"$dir/standalone/install.sh" <<EOF
VAULT_VERSION="$v"
url="https://raw.githubusercontent.com/darthjee/vault/\$VAULT_VERSION/install.sh"
EOF
  cat >"$dir/docs/agents/standalone/install.md" <<EOF
VAULT_VERSION="$v" matches FROM darthjee/vault:$v
EOF
  cat >"$dir/docs/agents/standalone/release-and-caveats.md" <<EOF
| \`darthjee/vault\` (base) | \`$v\` | multi-arch manifest |
EOF
}

@test "bump pins the image and rewrites the version everywhere" {
  printf '{"digest":"%s","manifests":[%s,%s]}\n' "$D2" \
    '{"platform":{"os":"linux","architecture":"amd64"}}' \
    '{"platform":{"os":"linux","architecture":"arm64"}}' \
    >"$STUB_MANIFESTS_DIR/darthjee_vault_9.4.0.json"
  write_tree "$TEST_ROOT/expected" 9.4.0 "$D2"
  run bash "$BUMP" 9.4.0
  [ "$status" -eq 0 ]
  diff -r "$TEST_ROOT/expected" "$ROOT"
}

@test "nothing is written when the image cannot be pinned" {
  cp -R "$ROOT" "$TEST_ROOT/snapshot"
  run bash "$BUMP" 9.4.0
  [ "$status" -ne 0 ]
  assert_output_contains "cannot inspect darthjee/vault:9.4.0"
  diff -r "$TEST_ROOT/snapshot" "$ROOT"
}

@test "a malformed version is refused before any docker call" {
  run bash "$BUMP" 9.4
  [ "$status" -eq 1 ]
  assert_output_contains "version must be in X.Y.Z format"
  refute_logged_prefix "docker"
}
