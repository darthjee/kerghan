#!/usr/bin/env bats
# The optional phpMyAdmin container (#728): the three config keys, their
# validation, `kerghan configure`, the cross-key warnings, the refused
# COMPOSE_PROFILES, and the wizard questions.

bats_require_minimum_version 1.5.0

load helpers/setup

# FIRST_PHPMYADMIN_VERSION - read from the client; BELOW_PHPMYADMIN_VERSION is
# a release before it (no phpMyAdmin in the image).
FIRST_PHPMYADMIN_VERSION="$(sed -n 's/^FIRST_PHPMYADMIN_VERSION="\([0-9.]*\)"$/\1/p' "$KERGHAN")"
IFS=. read -r _pmajor _pminor _ppatch <<<"$FIRST_PHPMYADMIN_VERSION"
if [ "$_ppatch" -gt 0 ]; then
  BELOW_PHPMYADMIN_VERSION="$_pmajor.$_pminor.$((_ppatch - 1))"
elif [ "$_pminor" -gt 0 ]; then
  BELOW_PHPMYADMIN_VERSION="$_pmajor.$((_pminor - 1)).0"
else
  BELOW_PHPMYADMIN_VERSION="$((_pmajor - 1)).0.0"
fi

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

# --- kerghan up: arguments ---

# up_calls - the `vault up` line.
up_calls() {
  vault_calls | grep '^vault up' || true
}

@test "by default up passes neither the profile nor a second port" {
  write_env_file
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  [[ "$(up_calls)" != *COMPOSE_PROFILES* ]]
  [[ "$(up_calls)" != *:8081* ]]
  refute_output_contains "phpMyAdmin"
}

@test "phpmyadmin=true passes the profile and the second port on 127.0.0.1:3050, and prints the URL" {
  write_env_file
  write_config "phpmyadmin=true"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  [[ "$(up_calls)" == *" -e COMPOSE_PROFILES=phpmyadmin -p 127.0.0.1:3050:8081 --runtime auto"* ]]
  assert_output_contains "Kerghan is running at http://127.0.0.1:3000"
  assert_output_contains "phpMyAdmin is at http://127.0.0.1:3050"
  assert_output_contains "The first start downloads the phpMyAdmin image; 'kerghan logs' shows the progress."
  refute_output_contains "warning"
}

@test "--phpmyadmin turns it on for one run and writes nothing to the config" {
  write_env_file
  run "$KERGHAN" up --phpmyadmin
  [ "$status" -eq 0 ]
  [[ "$(up_calls)" == *"-e COMPOSE_PROFILES=phpmyadmin -p 127.0.0.1:3050:8081"* ]]
  [ ! -e "$CONFIG_FILE" ]
}

@test "--no-phpmyadmin overrides phpmyadmin=true" {
  write_env_file
  write_config "phpmyadmin=true"
  run "$KERGHAN" up --no-phpmyadmin
  [ "$status" -eq 0 ]
  [[ "$(up_calls)" != *COMPOSE_PROFILES* ]]
  [[ "$(up_calls)" != *:8081* ]]
  [ "$(cat "$CONFIG_FILE")" = "phpmyadmin=true" ]
}

@test "a custom phpmyadmin-port and phpmyadmin-bind are published" {
  write_env_file
  write_config "phpmyadmin=true" "phpmyadmin-port=8081" "phpmyadmin-bind=127.0.0.2"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  [[ "$(up_calls)" == *"-p 127.0.0.2:8081:8081"* ]]
  assert_output_contains "phpMyAdmin is at http://127.0.0.2:8081"
}

@test "bind=0.0.0.0 never opens phpMyAdmin: its bind stays on loopback" {
  write_env_file
  write_config "phpmyadmin=true" "bind=0.0.0.0"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  [[ "$(up_calls)" == *"-p 0.0.0.0:3000:80"* ]]
  [[ "$(up_calls)" == *"-p 127.0.0.1:3050:8081"* ]]
}

@test "the up flags are accepted in any order with the others" {
  write_env_file
  run "$KERGHAN" up --no-auto-login --phpmyadmin -p 8080
  [ "$status" -eq 0 ]
  [[ "$(up_calls)" == *"-p 127.0.0.1:3050:8081"* ]]
}

# --- kerghan up: warnings ---

@test "a non-loopback phpmyadmin-bind warns, with the default password also publicly known" {
  write_env_file
  write_config "phpmyadmin=true" "phpmyadmin-bind=0.0.0.0"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "kerghan: warning: phpMyAdmin is published on 0.0.0.0: other machines can reach the database UI, and the MySQL password crosses the network unencrypted"
  assert_output_contains "kerghan: warning: the MySQL password is still the default one, which is publicly known"
  assert_output_contains "docs/agents/standalone/phpmyadmin.md"
  [[ "$(up_calls)" == *"-p 0.0.0.0:3050:8081"* ]]
}

@test "a first up has a generated MySQL password, so a non-loopback phpmyadmin-bind does not say it is publicly known" {
  write_config "phpmyadmin=true" "phpmyadmin-bind=0.0.0.0"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "phpMyAdmin is published on 0.0.0.0"
  refute_output_contains "publicly known"
  refute_output_contains "$(sed -n 's/^KERGHAN_MYSQL_PASSWORD=//p' "$ENV_FILE")"
}

@test "a custom MySQL password drops the publicly-known warning, and the password is never printed" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=s3cret-value"
  write_config "phpmyadmin=true" "phpmyadmin-bind=0.0.0.0"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "phpMyAdmin is published on 0.0.0.0"
  refute_output_contains "publicly known"
  refute_output_contains "s3cret-value"
}

@test "an empty KERGHAN_MYSQL_PASSWORD counts as the default" {
  write_env_file "KERGHAN_MYSQL_PASSWORD="
  write_config "phpmyadmin=true" "phpmyadmin-bind=0.0.0.0"
  run "$KERGHAN" up
  assert_output_contains "the MySQL password is still the default one"
}

# --- kerghan up: failures before touching the instance ---

@test "phpMyAdmin with variant=offline fails before touching anything" {
  write_env_file
  write_config "phpmyadmin=true" "variant=offline"
  run "$KERGHAN" up
  [ "$status" -eq 1 ]
  assert_output_contains "kerghan: error: phpMyAdmin needs the online variant"
  assert_output_contains "--no-phpmyadmin"
  [ -z "$(vault_calls)" ]
  refute_logged_prefix "docker"
}

@test "up --phpmyadmin --offline fails, and creates no kerghan.env" {
  run "$KERGHAN" up --phpmyadmin --offline
  [ "$status" -eq 1 ]
  assert_output_contains "phpMyAdmin needs the online variant"
  [ -z "$(vault_calls)" ]
  [ ! -e "$ENV_FILE" ]
}

@test "up --no-phpmyadmin --offline works with phpmyadmin=true" {
  write_env_file
  write_config "phpmyadmin=true"
  run "$KERGHAN" up --offline --no-phpmyadmin
  [ "$status" -eq 0 ]
}

@test "phpmyadmin-port equal to the Kerghan port fails, including one given with -p" {
  write_env_file
  write_config "phpmyadmin=true" "phpmyadmin-port=3000"
  run "$KERGHAN" up
  [ "$status" -eq 1 ]
  assert_output_contains "kerghan: error: phpmyadmin-port (3000) is the same as the Kerghan port"
  [ -z "$(vault_calls)" ]
  write_config "phpmyadmin=true"
  run "$KERGHAN" up -p 3050
  [ "$status" -eq 1 ]
  assert_output_contains "phpmyadmin-port (3050) is the same as the Kerghan port"
  [ -z "$(vault_calls)" ]
}

@test "the same ports are fine while phpMyAdmin is off" {
  write_env_file
  write_config "phpmyadmin-port=3000"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
}

@test "an explicit image-tag older than the phpMyAdmin release gets a hint and no port" {
  write_env_file
  write_config "phpmyadmin=true" "image-tag=$BELOW_PHPMYADMIN_VERSION"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "phpMyAdmin needs image 0.14.0 or newer"
  [[ "$(up_calls)" != *COMPOSE_PROFILES* ]]
  [[ "$(up_calls)" != *:8081* ]]
  refute_output_contains "phpMyAdmin is at"
}

@test "a non-semver image-tag keeps phpMyAdmin on" {
  write_env_file
  write_config "phpmyadmin=true" "image-tag=latest"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  [[ "$(up_calls)" == *"-p 127.0.0.1:3050:8081"* ]]
}

# --- kerghan up: recreation ---

setup_running() {
  write_env_file
  export STUB_VOLUME_EXISTS=1 STUB_RUNNING_IMAGE="$IMAGE" STUB_RUNNING_PORT=3000 \
    STUB_RUNNING_HOST_IP=127.0.0.1
}

@test "nothing changes when phpMyAdmin is off and was off" {
  setup_running
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "Kerghan is already running at http://127.0.0.1:3000"
  [ -z "$(vault_calls)" ]
}

@test "nothing changes when phpMyAdmin is on at the same address, and the URL is printed" {
  setup_running
  export STUB_RUNNING_PMA=127.0.0.1:3050
  write_config "phpmyadmin=true"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "Kerghan is already running at http://127.0.0.1:3000"
  assert_output_contains "phpMyAdmin is at http://127.0.0.1:3050"
  refute_output_contains "downloads the phpMyAdmin image"
  [ -z "$(vault_calls)" ]
}

@test "turning phpMyAdmin on recreates the instance and keeps the data volume" {
  setup_running
  write_config "phpmyadmin=true"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "turning phpMyAdmin on"
  [ "$(vault_calls | sed -n 1p)" = "vault down --name kerghan --stop-timeout 60" ]
  [[ "$(up_calls)" == *"-e COMPOSE_PROFILES=phpmyadmin -p 127.0.0.1:3050:8081"* ]]
  assert_output_contains "The first start downloads the phpMyAdmin image"
  refute_logged_prefix "docker volume rm"
}

@test "turning phpMyAdmin off recreates the instance without the profile and the port" {
  setup_running
  export STUB_RUNNING_PMA=127.0.0.1:3050
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "turning phpMyAdmin off"
  [ "$(vault_calls | sed -n 1p)" = "vault down --name kerghan --stop-timeout 60" ]
  [[ "$(up_calls)" != *COMPOSE_PROFILES* ]]
  refute_logged_prefix "docker volume rm"
}

@test "a forgotten --phpmyadmin is turned off by the next plain up" {
  setup_running
  export STUB_RUNNING_PMA=127.0.0.1:3050
  run "$KERGHAN" up --phpmyadmin
  [ -z "$(vault_calls)" ]
  run "$KERGHAN" up
  assert_output_contains "turning phpMyAdmin off"
}

@test "a changed phpmyadmin-port or phpmyadmin-bind moves phpMyAdmin" {
  setup_running
  export STUB_RUNNING_PMA=127.0.0.1:3050
  write_config "phpmyadmin=true" "phpmyadmin-port=4000"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "moving phpMyAdmin to 127.0.0.1:4000"
  refute_output_contains "downloads the phpMyAdmin image"
  : >"$STUB_LOG"
  write_config "phpmyadmin=true" "phpmyadmin-bind=127.0.0.2"
  run "$KERGHAN" up
  assert_output_contains "moving phpMyAdmin to 127.0.0.2:3050"
}

@test "a changed phpmyadmin-port while phpMyAdmin is off does not recreate" {
  setup_running
  write_config "phpmyadmin-port=4000" "phpmyadmin-bind=127.0.0.2"
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  [ -z "$(vault_calls)" ]
}

@test "an unknown phpMyAdmin state recreates the instance" {
  setup_running
  export STUB_RUNNING_PMA_FAIL=1
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "phpMyAdmin state unknown; recreating..."
  [[ "$(up_calls)" != *COMPOSE_PROFILES* ]]
}

# --- kerghan up: port conflict and failed start ---

@test "a busy phpmyadmin-port warns and names phpmyadmin-port" {
  write_env_file
  write_config "phpmyadmin=true"
  export STUB_LSOF_OUTPUT=$'p1\ncnginx\nn*:3050'
  run "$KERGHAN" up
  [ "$status" -eq 0 ]
  assert_output_contains "kerghan: warning: port 3050 is already in use by nginx (*:3050)"
  assert_output_contains "kerghan: warning: phpMyAdmin is published on 127.0.0.1:3050 only"
  assert_output_contains "kerghan: hint: set phpmyadmin-port= in ~/.kerghan/config to pick another port"
  # The lsof stub answers for every port, so Kerghan's own port warns as well.
  [ "$(printf '%s\n' "$output" | grep -c "is already in use")" -eq 2 ]
}

@test "a port conflict reported by vault also names phpmyadmin-port when it is on" {
  write_env_file
  write_config "phpmyadmin=true"
  export STUB_VAULT_UP_EXIT=1 STUB_VAULT_UP_STDERR="port is already allocated"
  run "$KERGHAN" up
  [ "$status" -eq 1 ]
  assert_output_contains "use 'kerghan up -p <port>' or set port="
  assert_output_contains "set phpmyadmin-port= in ~/.kerghan/config"
}

@test "a failed vault up with phpMyAdmin on suggests --no-phpmyadmin" {
  write_env_file
  write_config "phpmyadmin=true"
  export STUB_VAULT_UP_EXIT=1 STUB_VAULT_UP_STDERR="pull access denied"
  run "$KERGHAN" up
  [ "$status" -eq 1 ]
  assert_output_contains "kerghan up --no-phpmyadmin"
}

@test "a failed vault up with phpMyAdmin off does not mention it" {
  write_env_file
  export STUB_VAULT_UP_EXIT=1 STUB_VAULT_UP_STDERR="pull access denied"
  run "$KERGHAN" up
  [ "$status" -eq 1 ]
  refute_output_contains "phpMyAdmin"
}

# --- changing the MySQL password (docs/agents/standalone/phpmyadmin.md) ---

@test "configure KERGHAN_MYSQL_PASSWORD=- reads the new value from stdin and writes it to kerghan.env" {
  write_env_file
  run bash -c "printf 'N3wPassw0rdXyz\n' | '$KERGHAN' configure KERGHAN_MYSQL_PASSWORD=-"
  [ "$status" -eq 0 ]
  grep -qx 'KERGHAN_MYSQL_PASSWORD=N3wPassw0rdXyz' "$ENV_FILE"
  assert_output_contains "KERGHAN_MYSQL_PASSWORD: changed"
  assert_output_contains "Run 'kerghan down && kerghan up' to apply."
  refute_output_contains "N3wPassw0rdXyz"
  refute_output_contains "kerghan -> "
}

@test "configure never prints the old or new MySQL password in the change list" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=0ldPassw0rdXyz"
  run bash -c "printf 'N3wPassw0rdXyz\n' | '$KERGHAN' configure KERGHAN_MYSQL_PASSWORD=- 2>&1"
  [ "$status" -eq 0 ]
  grep -qx 'KERGHAN_MYSQL_PASSWORD=N3wPassw0rdXyz' "$ENV_FILE"
  assert_output_contains "KERGHAN_MYSQL_PASSWORD: changed"
  refute_output_contains "N3wPassw0rdXyz"
  refute_output_contains "0ldPassw0rdXyz"
}

@test "the configure listing and single read mask the MySQL password, --show-secrets shows it" {
  write_env_file "KERGHAN_MYSQL_PASSWORD=s3cret-value"
  run "$KERGHAN" configure
  [ "$status" -eq 0 ]
  refute_output_contains "s3cret-value"
  [ "$(list_row KERGHAN_MYSQL_PASSWORD)" = " KERGHAN_MYSQL_PASSWORD ******** file" ]
  run "$KERGHAN" configure KERGHAN_MYSQL_PASSWORD
  [ "$status" -eq 0 ]
  [ "$output" = "******** (set)" ]
  run "$KERGHAN" configure --show-secrets KERGHAN_MYSQL_PASSWORD
  [ "$output" = "s3cret-value" ]
}

@test "an inline KERGHAN_MYSQL_PASSWORD=value hints to use KEY=- and does not print the value" {
  write_env_file
  run "$KERGHAN" configure KERGHAN_MYSQL_PASSWORD=inl1nePassw0rd
  [ "$status" -eq 0 ]
  assert_output_contains "KERGHAN_MYSQL_PASSWORD=-"
  assert_output_contains "KERGHAN_MYSQL_PASSWORD: changed"
  refute_output_contains "inl1nePassw0rd"
}
