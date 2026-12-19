#!/usr/bin/env bats
# reset asks before wiping the data volume, and keeps kerghan.env.

load helpers/setup

@test "reset declined with n does nothing" {
  write_env_file
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"n"
  [ "$status" -eq 0 ]
  assert_output_contains "Continue? [y/N]"
  assert_output_contains "Aborted."
  refute_logged_prefix "vault"
  refute_logged_prefix "docker volume rm"
}

@test "reset with empty input (the default) does nothing" {
  write_env_file
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<""
  [ "$status" -eq 0 ]
  assert_output_contains "Aborted."
  refute_logged_prefix "vault"
  refute_logged_prefix "docker volume rm"
}

@test "reset with closed stdin does nothing" {
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset </dev/null
  [ "$status" -eq 0 ]
  refute_logged_prefix "vault"
  refute_logged_prefix "docker volume rm"
}

@test "reset confirmed with y stops the instance, removes the volume and keeps kerghan.env" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=s3cret-value"
  before="$(cat "$ENV_FILE")"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  [ "$(grep -E '^(vault|docker volume rm)' "$STUB_LOG" | sed -n 1p)" = "vault down --name kerghan --stop-timeout 60" ]
  [ "$(grep -E '^(vault|docker volume rm)' "$STUB_LOG" | sed -n 2p)" = "docker volume rm vault-kerghan-data" ]
  [ "$(cat "$ENV_FILE")" = "$before" ]
  assert_output_contains "Removed volume vault-kerghan-data."
  assert_output_contains "Kerghan data wiped; $ENV_FILE was kept."
  refute_output_contains "newly generated"
  refute_logged_prefix "openssl"
}

@test "reset accepts YES in any case" {
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"YeS"
  [ "$status" -eq 0 ]
  assert_logged "docker volume rm vault-kerghan-data"
}

@test "reset tolerates a missing volume" {
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_logged "vault down --name kerghan --stop-timeout 60"
  refute_logged_prefix "docker volume rm"
  assert_output_contains "does not exist"
}

# --- the default MySQL password is replaced (#730) ---

# assert_new_mysql_password - kerghan.env has one generated MySQL password and
# the output never shows it.
assert_new_mysql_password() {
  [ "$(grep -c '^KERGHAN_MYSQL_PASSWORD=' "$ENV_FILE")" -eq 1 ]
  grep -qE '^KERGHAN_MYSQL_PASSWORD=[0-9a-f]{48}$' "$ENV_FILE"
  [ "$(file_mode "$ENV_FILE")" = "600" ]
  assert_logged "openssl rand -hex 24"
  assert_output_contains "was kept, with a newly generated database password."
  refute_output_contains "$(sed -n 's/^KERGHAN_MYSQL_PASSWORD=//p' "$ENV_FILE")"
}

# assert_env_unchanged - kerghan.env is as saved in $TEST_ROOT/before.
assert_env_unchanged() {
  cmp "$ENV_FILE" "$TEST_ROOT/before"
  refute_logged_prefix "openssl"
  refute_output_contains "newly generated"
}

@test "reset replaces a missing MySQL password with a generated one, other lines unchanged" {
  write_env_file "MY_VAR=hello"
  cp "$ENV_FILE" "$TEST_ROOT/before"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_new_mysql_password
  [ "$(head -n "$(wc -l <"$TEST_ROOT/before")" "$ENV_FILE")" = "$(cat "$TEST_ROOT/before")" ]
  [ "$(tail -n 1 "$ENV_FILE" | sed 's/=.*//')" = "KERGHAN_MYSQL_PASSWORD" ]
}

@test "reset replaces an empty MySQL password in place" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=" "MY_VAR=hello"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_new_mysql_password
  [ "$(tail -n 1 "$ENV_FILE")" = "MY_VAR=hello" ]
}

@test "reset replaces the default MySQL password kerghan" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=kerghan"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_new_mysql_password
  ! grep -qx 'KERGHAN_MYSQL_PASSWORD=kerghan' "$ENV_FILE"
}

@test "reset keeps a custom MySQL password" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=s3cret-value"
  cp "$ENV_FILE" "$TEST_ROOT/before"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_env_unchanged
}

@test "reset leaves a bare KERGHAN_MYSQL_PASSWORD line alone" {
  write_env_file "KERGHAN_MYSQL_PASSWORD"
  cp "$ENV_FILE" "$TEST_ROOT/before"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_env_unchanged
}

@test "reset with repeated MySQL lines follows the last one: a custom last value is kept" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=kerghan" "KERGHAN_MYSQL_PASSWORD=s3cret-value"
  cp "$ENV_FILE" "$TEST_ROOT/before"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_env_unchanged
}

@test "reset with repeated MySQL lines follows the last one: a default last value leaves one line" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=s3cret-value" "KERGHAN_MYSQL_PASSWORD=kerghan"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_new_mysql_password
  ! grep -q 's3cret-value' "$ENV_FILE"
}

@test "reset without kerghan.env writes none" {
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  [ ! -e "$ENV_FILE" ]
  refute_logged_prefix "openssl"
  assert_output_contains "Kerghan data wiped; $ENV_FILE was kept."
}

@test "a declined reset does not change the MySQL password" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=kerghan"
  cp "$ENV_FILE" "$TEST_ROOT/before"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"n"
  [ "$status" -eq 0 ]
  cmp "$ENV_FILE" "$TEST_ROOT/before"
  refute_logged_prefix "openssl"
}

@test "reset with a missing volume, confirmed by docker volume ls, replaces the default password" {
  write_env_file
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_logged "docker volume ls -q"
  assert_output_contains "does not exist"
  assert_new_mysql_password
}

@test "reset with a failing docker volume ls leaves the password and warns" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=kerghan"
  cp "$ENV_FILE" "$TEST_ROOT/before"
  export STUB_VOLUME_LS_FAIL=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_output_contains "kerghan: warning: could not check whether volume vault-kerghan-data exists"
  assert_output_contains "the database password in $ENV_FILE was not changed"
  assert_env_unchanged
}

@test "reset with a volume that is listed but cannot be inspected leaves the password and warns" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=kerghan"
  cp "$ENV_FILE" "$TEST_ROOT/before"
  export STUB_VOLUME_EXISTS=1 STUB_VOLUME_INSPECT_FAIL=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_output_contains "could not confirm that volume vault-kerghan-data is gone"
  refute_output_contains "does not exist"
  assert_env_unchanged
}

@test "reset with a failed write warns, leaves kerghan.env unchanged and exits 0" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=kerghan"
  cp "$ENV_FILE" "$TEST_ROOT/before"
  cp "$BATS_TEST_DIRNAME/stubs/mv" "$STUB_BIN/mv"
  chmod +x "$STUB_BIN/mv"
  export STUB_VOLUME_EXISTS=1 STUB_MV_FAIL=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_output_contains "could not write the new database password; the one in $ENV_FILE was not changed"
  cmp "$ENV_FILE" "$TEST_ROOT/before"
  refute_output_contains "newly generated"
  assert_output_contains "Kerghan data wiped; $ENV_FILE was kept."
}

@test "reset with a failing openssl warns, leaves kerghan.env unchanged and exits 0" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=kerghan"
  cp "$ENV_FILE" "$TEST_ROOT/before"
  printf '#!/bin/sh\nexit 1\n' >"$STUB_BIN/openssl"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  assert_output_contains "could not generate a database password"
  cmp "$ENV_FILE" "$TEST_ROOT/before"
  refute_output_contains "newly generated"
}

@test "reset writes the new password through a symlinked kerghan.env" {
  mkdir -p "$HOME/.kerghan" "$TEST_ROOT/dotfiles"
  write_env_file
  mv "$ENV_FILE" "$TEST_ROOT/dotfiles/kerghan.env"
  ln -s "$TEST_ROOT/dotfiles/kerghan.env" "$ENV_FILE"
  export STUB_VOLUME_EXISTS=1
  run "$KERGHAN" reset <<<"y"
  [ "$status" -eq 0 ]
  [ -L "$ENV_FILE" ]
  grep -qE '^KERGHAN_MYSQL_PASSWORD=[0-9a-f]{48}$' "$TEST_ROOT/dotfiles/kerghan.env"
}
