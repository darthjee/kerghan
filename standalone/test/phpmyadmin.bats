#!/usr/bin/env bats
# The optional phpMyAdmin container (#728): the three config keys, their
# validation, `kerghan configure`, the cross-key warnings, the refused
# COMPOSE_PROFILES, and the wizard questions.

bats_require_minimum_version 1.5.0

load helpers/setup

# run_wizard <input> [args...] - runs `kerghan wizard [args]` with <input>
# (printf %b: \n separates the answers) on stdin, as a terminal.
run_wizard() {
  local input="$1"
  shift
  # shellcheck disable=SC2016 # expanded by the inner bash
  run --separate-stderr bash -c \
    'printf "%b" "$1" | KERGHAN_ASSUME_TTY=true "$2" wizard "${@:3}"' \
    _ "$input" "$KERGHAN" ${@+"$@"}
}

# --- settings ---

# list_row <key> - the listing row of <key>, spaces squeezed.
list_row() {
  printf '%s\n' "$output" | grep -E "^  $1 " | tr -s ' '
}

@test "the phpmyadmin settings default to false, 3050 and 127.0.0.1" {
  run "$KERGHAN" configure
  [ "$status" -eq 0 ]
  [ "$(list_row phpmyadmin)" = " phpmyadmin false default" ]
  [ "$(list_row phpmyadmin-port)" = " phpmyadmin-port 3050 default" ]
  [ "$(list_row phpmyadmin-bind)" = " phpmyadmin-bind 127.0.0.1 default" ]
}

@test "the phpmyadmin-bind default stays on loopback with bind=0.0.0.0" {
  write_config "bind=0.0.0.0"
  run "$KERGHAN" configure
  [ "$status" -eq 0 ]
  [ "$(list_row phpmyadmin-bind)" = " phpmyadmin-bind 127.0.0.1 default" ]
}

@test "the phpmyadmin settings are read from the config file" {
  write_config "phpmyadmin=true" "phpmyadmin-port=8081" "phpmyadmin-bind=10.0.0.5"
  run "$KERGHAN" configure phpmyadmin
  [ "$output" = "true" ]
  run "$KERGHAN" configure phpmyadmin-port
  [ "$output" = "8081" ]
  run "$KERGHAN" configure phpmyadmin-bind
  [ "$output" = "10.0.0.5" ]
}

@test "invalid phpmyadmin values fail with the line number and touch nothing" {
  local bad
  for bad in "phpmyadmin=maybe" "phpmyadmin=1" "phpmyadmin-port=abc" "phpmyadmin-port=0" \
    "phpmyadmin-port=70000" "phpmyadmin-bind=localhost" "phpmyadmin-bind=1.2.3" "phpmyadmin-bind=::1"; do
    : >"$STUB_LOG"
    write_env_file
    write_config "# first line" "$bad"
    run "$KERGHAN" up
    if [ "$status" -ne 1 ]; then
      echo "expected status 1 for '$bad', got $status: $output" >&2
      return 1
    fi
    assert_output_contains "kerghan: error: $CONFIG_FILE:2: invalid ${bad%%=*} '${bad#*=}'"
    [ -z "$(vault_calls)" ]
  done
}

@test "an empty phpmyadmin value uses the default" {
  write_config "phpmyadmin=" "phpmyadmin-port=" "phpmyadmin-bind="
  run "$KERGHAN" configure
  [ "$status" -eq 0 ]
  [ "$(list_row phpmyadmin-port)" = " phpmyadmin-port 3050 default" ]
}

# --- kerghan configure ---

@test "configure writes the phpmyadmin settings and tells to run up" {
  write_env_file
  run "$KERGHAN" configure phpmyadmin=true phpmyadmin-port=8081 phpmyadmin-bind=127.0.0.2
  [ "$status" -eq 0 ]
  [ "$(cat "$CONFIG_FILE")" = "phpmyadmin=true
phpmyadmin-port=8081
phpmyadmin-bind=127.0.0.2" ]
  assert_output_contains "phpmyadmin: false (default) -> true"
  assert_output_contains "Run 'kerghan up' to apply"
}

@test "configure refuses invalid phpmyadmin values with the expected text" {
  run "$KERGHAN" configure phpmyadmin=maybe
  [ "$status" -eq 1 ]
  assert_output_contains "invalid phpmyadmin 'maybe' (expected true or false)"
  run "$KERGHAN" configure phpmyadmin-port=99999
  [ "$status" -eq 1 ]
  assert_output_contains "invalid phpmyadmin-port '99999' (expected 1-65535)"
  run "$KERGHAN" configure phpmyadmin-bind=nope
  [ "$status" -eq 1 ]
  assert_output_contains "invalid phpmyadmin-bind 'nope' (expected an IPv4 address)"
  [ ! -e "$CONFIG_FILE" ]
}

@test "configure --unset returns the phpmyadmin settings to their defaults" {
  write_config "phpmyadmin=true" "phpmyadmin-port=8081"
  run "$KERGHAN" configure --unset phpmyadmin --unset phpmyadmin-port
  [ "$status" -eq 0 ]
  [ "$(cat "$CONFIG_FILE")" = "" ]
  run "$KERGHAN" configure
  [ "$(list_row phpmyadmin)" = " phpmyadmin false default" ]
}

@test "the usage lists the three settings and the up flags" {
  run "$KERGHAN" help
  assert_output_contains "[--[no-]phpmyadmin]"
  assert_output_contains "--phpmyadmin       also start phpMyAdmin"
  assert_output_contains "phpmyadmin=false"
  assert_output_contains "phpmyadmin-port=3050"
  assert_output_contains "phpmyadmin-bind=127.0.0.1"
}

# --- kerghan.env ---

@test "kerghan.env may not set COMPOSE_PROFILES" {
  write_env_file "COMPOSE_PROFILES=phpmyadmin"
  run "$KERGHAN" up
  [ "$status" -eq 1 ]
  assert_output_contains "sets COMPOSE_PROFILES, which the client manages itself"
  assert_output_contains "phpmyadmin (--[no-]phpmyadmin)"
  [ -z "$(vault_calls)" ]
}

@test "configure refuses COMPOSE_PROFILES in kerghan.env" {
  write_env_file
  run "$KERGHAN" configure COMPOSE_PROFILES=phpmyadmin
  [ "$status" -eq 1 ]
  assert_output_contains "COMPOSE_PROFILES is managed by the client and cannot be set in kerghan.env"
}

# --- cross-key warnings of configure ---

@test "phpmyadmin on with a non-loopback bind warns, and says the default password is known" {
  write_env_file
  run "$KERGHAN" configure phpmyadmin=true phpmyadmin-bind=0.0.0.0
  [ "$status" -eq 0 ]
  assert_output_contains "warning: phpMyAdmin is published on 0.0.0.0: other machines can reach the database UI, and the MySQL password crosses the network unencrypted"
  assert_output_contains "the MySQL password is still the default one, which is publicly known"
  assert_output_contains "docs/agents/standalone/phpmyadmin.md"
}

@test "the default-password warning is also given when KERGHAN_MYSQL_PASSWORD is kerghan" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=kerghan"
  run "$KERGHAN" configure phpmyadmin=true phpmyadmin-bind=0.0.0.0
  assert_output_contains "the MySQL password is still the default one"
}

@test "a custom MySQL password drops the default-password warning only" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=s3cret-value"
  run "$KERGHAN" configure phpmyadmin=true phpmyadmin-bind=0.0.0.0
  [ "$status" -eq 0 ]
  assert_output_contains "phpMyAdmin is published on 0.0.0.0"
  refute_output_contains "publicly known"
}

@test "phpmyadmin on with the default loopback bind does not warn" {
  write_env_file
  run "$KERGHAN" configure phpmyadmin=true
  [ "$status" -eq 0 ]
  refute_output_contains "warning"
}

@test "a non-loopback phpmyadmin-bind does not warn while phpmyadmin is off" {
  write_env_file
  run "$KERGHAN" configure phpmyadmin-bind=0.0.0.0
  [ "$status" -eq 0 ]
  refute_output_contains "phpMyAdmin is published"
}

@test "phpmyadmin on with the offline variant warns that up will fail" {
  write_env_file
  run "$KERGHAN" configure phpmyadmin=true variant=offline
  [ "$status" -eq 0 ]
  assert_output_contains "phpmyadmin=true needs the online variant, but variant=offline: 'kerghan up' will fail"
}

@test "phpmyadmin-port equal to port warns that up will fail" {
  write_env_file
  run "$KERGHAN" configure phpmyadmin=true phpmyadmin-port=3000
  [ "$status" -eq 0 ]
  assert_output_contains "phpmyadmin-port is the same as port (3000): 'kerghan up' will fail"
}

# --- wizard ---

@test "the wizard asks phpmyadmin only with --advanced, and the port and bind only when it is on" {
  write_env_file
  run_wizard "\n\n\n\n\n\n\n\n"
  [ "$status" -eq 0 ]
  [[ "$stderr" != *phpMyAdmin* ]]
  run_wizard "\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n" --advanced
  [ "$status" -eq 0 ]
  [[ "$stderr" == *"Start phpMyAdmin, a database UI (true/false) [false]"* ]]
  [[ "$stderr" != *"phpMyAdmin port"* ]]
  [[ "$stderr" != *"phpMyAdmin bind address"* ]]
}

@test "the wizard asks the phpMyAdmin port and bind after a true answer under --advanced" {
  write_env_file
  run_wizard "\n\n\n\n\n\n\n\n\n\ntrue\n8081\n127.0.0.2\n\n\n\n\n\n\n\n\n\n" --advanced
  [ "$status" -eq 0 ]
  [[ "$stderr" == *"phpMyAdmin port [3050]"* ]]
  [[ "$stderr" == *"phpMyAdmin bind address [127.0.0.1]"* ]]
  [ "$(cat "$CONFIG_FILE")" = "phpmyadmin=true
phpmyadmin-port=8081
phpmyadmin-bind=127.0.0.2" ]
}

@test "the wizard does not ask the phpMyAdmin port without --advanced even when it is on" {
  write_env_file
  write_config "phpmyadmin=true"
  run_wizard "\n\n\n\n\n\n\n\n"
  [ "$status" -eq 0 ]
  [[ "$stderr" != *"phpMyAdmin port"* ]]
}

@test "an invalid phpmyadmin-port line is asked without --advanced, so the write cannot fail" {
  write_env_file
  write_config "phpmyadmin-port=bogus"
  run_wizard "\n\n\n\n\n\n\n\n\n\n"
  [ "$status" -eq 0 ]
  [[ "$stderr" == *"phpMyAdmin port [3050] (current value 'bogus' is invalid)"* ]]
  [ "$(cat "$CONFIG_FILE")" = "phpmyadmin-port=3050" ]
}
