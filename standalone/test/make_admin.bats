#!/usr/bin/env bats
# kerghan make-admin <username>: runs the backend's make-admin CLI inside the
# kerghan container and turns its exit code into a hint (0 done, 1 other failure,
# 3 default user, 4 not found, 5 denied, 10 image without the command). The
# client exits 0, 1 or 2 (usage). See cmd_make_admin.

load helpers/setup

setup() {
  TEST_ROOT="$(mktemp -d "$BATS_TMPDIR/kerghan-test.XXXXXX")"
  export HOME="$TEST_ROOT/home"
  STUB_BIN="$TEST_ROOT/bin"
  mkdir -p "$HOME" "$STUB_BIN"
  cp "$BATS_TEST_DIRNAME/stubs/vault" "$BATS_TEST_DIRNAME/stubs/docker" "$STUB_BIN/"
  chmod +x "$STUB_BIN"/*
  export SYSTEM_PATH="$PATH"
  export PATH="$STUB_BIN:$PATH"
  export STUB_LOG="$TEST_ROOT/stub.log"
  : >"$STUB_LOG"
  : >"$STUB_LOG.args"
  unset STUB_MAKE_ADMIN_EXIT STUB_MAKE_ADMIN_STDOUT STUB_MAKE_ADMIN_STDERR
  export STUB_RUNNING_IMAGE="$IMAGE"
  CONFIG_FILE="$HOME/.kerghan/config"
}

SCRIPT='test -f dist/auth/cli/make-admin.js || exit 10; exec node dist/auth/cli/make-admin.js "$1"'

# assert_no_vault_call - the vault stub was never called.
assert_no_vault_call() {
  if [ -n "$(vault_calls)" ]; then
    echo "unexpected vault calls:" >&2
    vault_calls >&2
    return 1
  fi
}

# assert_vault_args <username> - exactly one vault call, with the script above
# and <username> as separate arguments.
assert_vault_args() {
  local expected actual
  expected="[compose][--name][kerghan][exec][-T][kerghan][sh][-c][$SCRIPT][sh][$1]"
  actual="$(cat "$STUB_LOG.args")"
  if [ "$actual" != "$expected" ]; then
    echo "--- expected ---" >&2
    echo "$expected" >&2
    echo "--- actual ---" >&2
    echo "$actual" >&2
    return 1
  fi
}

# --- Arguments --------------------------------------------------------------

@test "no username: usage error, exit 2, no vault call" {
  run "$KERGHAN" make-admin
  [ "$status" -eq 2 ]
  assert_output_contains "kerghan: error: missing username"
  assert_output_contains "Usage: kerghan"
  assert_no_vault_call
}

@test "-- alone: usage error, exit 2" {
  run "$KERGHAN" make-admin --
  [ "$status" -eq 2 ]
  assert_output_contains "kerghan: error: missing username"
  assert_no_vault_call
}

@test "empty username: usage error, exit 2" {
  run "$KERGHAN" make-admin ""
  [ "$status" -eq 2 ]
  assert_output_contains "kerghan: error: the username is empty"
  assert_no_vault_call
}

@test "empty username after --: usage error, exit 2" {
  run "$KERGHAN" make-admin -- ""
  [ "$status" -eq 2 ]
  assert_output_contains "kerghan: error: the username is empty"
  assert_no_vault_call
}

@test "extra argument: usage error, exit 2" {
  run "$KERGHAN" make-admin bob alice
  [ "$status" -eq 2 ]
  assert_output_contains "kerghan: error: unexpected argument 'alice'"
  assert_no_vault_call
}

@test "extra argument after --: usage error, exit 2" {
  run "$KERGHAN" make-admin -- bob alice
  [ "$status" -eq 2 ]
  assert_output_contains "kerghan: error: unexpected argument 'alice'"
  assert_no_vault_call
}

@test "unknown option: usage error, exit 2" {
  run "$KERGHAN" make-admin --force
  [ "$status" -eq 2 ]
  assert_output_contains "kerghan: error: unknown option '--force'"
  assert_no_vault_call
}

@test "a username starting with - is an unknown option without --" {
  run "$KERGHAN" make-admin -bob
  [ "$status" -eq 2 ]
  assert_output_contains "kerghan: error: unknown option '-bob'"
  assert_no_vault_call
}

@test "a second -- is the username, not an option" {
  run "$KERGHAN" make-admin -- --
  [ "$status" -eq 0 ]
  assert_vault_args "--"
}

@test "-- lets a username starting with - through unchanged" {
  run "$KERGHAN" make-admin -- -bob
  [ "$status" -eq 0 ]
  assert_vault_args "-bob"
}

@test "a plain username reaches vault compose exec as one argument" {
  run "$KERGHAN" make-admin bob
  [ "$status" -eq 0 ]
  assert_vault_args "bob"
  [ "$(wc -l <"$STUB_LOG.args" | tr -d ' ')" -eq 1 ]
}

@test "usernames with spaces, quotes and shell syntax reach vault unchanged" {
  local name
  for name in 'bob smith' "o'brien" 'say "hi"' 'a;b' '$(touch pwned)' '`touch pwned`' 'a|b&c' '*' '$HOME' 'a\b'; do
    : >"$STUB_LOG.args"
    run "$KERGHAN" make-admin "$name"
    [ "$status" -eq 0 ]
    assert_vault_args "$name"
  done
  [ ! -e pwned ]
}

# --- Not running ------------------------------------------------------------

@test "not running: error with the hint, exit 1, no vault compose call" {
  unset STUB_RUNNING_IMAGE
  run "$KERGHAN" make-admin bob
  [ "$status" -eq 1 ]
  assert_output_contains "kerghan: error: Kerghan is not running"
  assert_output_contains "kerghan: hint: start it with 'kerghan up'"
  assert_no_vault_call
}

@test "stopped container: counts as not running" {
  export STUB_RUNNING_STATE=false
  run "$KERGHAN" make-admin bob
  [ "$status" -eq 1 ]
  assert_output_contains "kerghan: error: Kerghan is not running"
  assert_no_vault_call
}

# --- Exit codes of the backend CLI -------------------------------------------

@test "exit 0: the CLI's result line is forwarded and nothing is added" {
  export STUB_MAKE_ADMIN_STDOUT='"bob" is now an admin'
  run "$KERGHAN" make-admin bob
  [ "$status" -eq 0 ]
  [ "$output" = '"bob" is now an admin' ]
}

@test "exit 1: the CLI's error is forwarded, with the diagnose hint, exit 1" {
  export STUB_MAKE_ADMIN_EXIT=1
  export STUB_MAKE_ADMIN_STDERR='could not make "bob" an admin: connection refused'
  run "$KERGHAN" make-admin bob
  [ "$status" -eq 1 ]
  assert_output_contains 'could not make "bob" an admin: connection refused'
  assert_output_contains "kerghan: hint: run 'kerghan diagnose' for details"
}

@test "exit 3: the default user, with the configure hint, exit 1" {
  export STUB_MAKE_ADMIN_EXIT=3
  export STUB_MAKE_ADMIN_STDERR='"admin" is the default user'
  run "$KERGHAN" make-admin admin
  [ "$status" -eq 1 ]
  assert_output_contains '"admin" is the default user'
  assert_output_contains "kerghan: hint: to make the default user an admin, run 'kerghan configure KERGHAN_DEFAULT_USER_ADMIN=true', then 'kerghan down && kerghan up'"
  refute_output_contains "kerghan diagnose"
}

@test "exit 4: user not found, nothing added, exit 1" {
  export STUB_MAKE_ADMIN_EXIT=4
  export STUB_MAKE_ADMIN_STDERR='user "nobody" not found'
  run "$KERGHAN" make-admin nobody
  [ "$status" -eq 1 ]
  [ "$output" = 'user "nobody" not found' ]
}

@test "exit 5: denied user, nothing added, exit 1" {
  export STUB_MAKE_ADMIN_EXIT=5
  export STUB_MAKE_ADMIN_STDERR='"mallory" is denied'
  run "$KERGHAN" make-admin mallory
  [ "$status" -eq 1 ]
  [ "$output" = '"mallory" is denied' ]
}

@test "exit 10: an image without the command, with the update hint, exit 1" {
  export STUB_MAKE_ADMIN_EXIT=10
  run "$KERGHAN" make-admin bob
  [ "$status" -eq 1 ]
  assert_output_contains "kerghan: error: the running image does not have the make-admin command"
  assert_output_contains "kerghan: hint: run 'kerghan update' to get a newer image, or restart the instance on the current image with 'kerghan down && kerghan up'"
}

@test "any other exit code (an exec failure): the diagnose hint, exit 1" {
  local code
  for code in 2 125 126 127 137; do
    export STUB_MAKE_ADMIN_EXIT="$code"
    run "$KERGHAN" make-admin bob
    [ "$status" -eq 1 ]
    assert_output_contains "kerghan: hint: run 'kerghan diagnose' for details"
  done
}

# --- Config -----------------------------------------------------------------

@test "a broken ~/.kerghan/config never blocks the command" {
  write_config "port=notaport" "this is not a setting" "variant=weird"
  run "$KERGHAN" make-admin bob
  [ "$status" -eq 0 ]
  assert_vault_args "bob"
  refute_output_contains "config"
}

@test "an unreadable ~/.kerghan/config is not read" {
  write_config "port=3000"
  chmod 000 "$CONFIG_FILE"
  run "$KERGHAN" make-admin bob
  chmod 600 "$CONFIG_FILE"
  [ "$status" -eq 0 ]
  assert_vault_args "bob"
}

@test "make-admin is in the help" {
  run "$KERGHAN" help
  [ "$status" -eq 0 ]
  assert_output_contains "make-admin <username>"
}
