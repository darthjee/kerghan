# Shared harness for the Render deploy script tests: curl, sleep and git stubs
# first on PATH and STUB_LOG assertions.
# shellcheck disable=SC2034,SC2154 # DEPLOY and DIGEST are used and $output set by the .bats files

DEPLOY="$BATS_TEST_DIRNAME/../deploy.sh"
DIGEST=sha256:cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/deploy-test.XXXXXX")"
  STUB_BIN="$TEST_ROOT/bin"
  mkdir -p "$STUB_BIN"
  cp "$BATS_TEST_DIRNAME/stubs/curl" "$BATS_TEST_DIRNAME/stubs/sleep" \
    "$BATS_TEST_DIRNAME/stubs/git" "$STUB_BIN/"
  chmod +x "$STUB_BIN"/*
  export PATH="$STUB_BIN:$PATH"
  export STUB_LOG="$TEST_ROOT/stub.log"
  : >"$STUB_LOG"
  export RENDER_API_KEY="test-key"
  unset CIRCLE_TAG RENDER_SERVICE_NAME \
    STUB_DEPLOY_FAIL STUB_DEPLOY_RESPONSE STUB_DEPLOY_STATUSES STUB_GIT_TAGS STUB_GIT_DESCRIBE
  export KERGHAN_DIGEST_FILE="$TEST_ROOT/kerghan-digest"
}

teardown() {
  rm -rf "$TEST_ROOT"
}

# assert_logged <exact line>
assert_logged() {
  if ! grep -qxF -- "$1" "$STUB_LOG"; then
    echo "expected stub call: $1" >&2
    echo "--- stub log ---" >&2
    cat "$STUB_LOG" >&2
    return 1
  fi
}

# refute_logged_prefix <prefix> - no STUB_LOG line starts with <prefix>.
refute_logged_prefix() {
  local line
  while IFS= read -r line; do
    case "$line" in
      "$1"*)
        echo "unexpected stub call: $line" >&2
        return 1
        ;;
    esac
  done <"$STUB_LOG"
}

# assert_output_contains <text>
assert_output_contains() {
  case "$output" in
    *"$1"*) ;;
    *)
      echo "expected output to contain: $1" >&2
      echo "--- output ---" >&2
      echo "$output" >&2
      return 1
      ;;
  esac
}

# write_digest_file [line...] - writes the release-kerghan digest file used by the
# test, one argument per line (default `kerghan=$DIGEST`).
write_digest_file() {
  if [ "$#" -eq 0 ]; then
    set -- "kerghan=$DIGEST"
  fi
  printf '%s\n' "$@" >"$KERGHAN_DIGEST_FILE"
}

# deploy_post [digest] - the expected deploy request of the pinned image.
deploy_post() {
  echo "curl POST https://api.render.com/v1/services/srv-123/deploys {\"imageUrl\":\"docker.io/darthjee/kerghan@${1:-$DIGEST}\"}"
}
