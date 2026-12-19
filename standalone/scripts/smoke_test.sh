#!/usr/bin/env bash
# Smoke test for darthjee/kerghan-standalone (run from the repo root).
#
# Builds the standalone image (unless SKIP_BUILD=true), boots it with
# --privileged, checks /health.json and / through Tent on Vault port 80,
# restarts the container with its data volume kept, and checks that no env
# file or secret is baked into the image. Always removes its container and
# data volume.
#
# /health.json must also identify Kerghan after the first boot: its body holds
# "app":"kerghan" and a <n>.<n>.<n> "version", equal to the tag of KERGHAN_IMAGE
# in /vault/.env when that tag is a release version (so an inner image released
# before the marker fails).
#
# /vault/.env must hold only the six *_IMAGE variables. KERGHAN_IMAGE must be
# darthjee/kerghan:$KERGHAN_VERSION, with an optional @sha256:<digest> in the
# online image (none in a local unpinned build) and never in the offline one
# (SMOKE_EXPECT_OFFLINE=true). The other five must equal their pins in the
# `images` file of this checkout: the full <repo>:<tag>@sha256:<digest>
# reference in the online image, and <repo>:<tag> alone in the offline one. In
# the online image it also checks, after the first boot, that the inner mysql,
# tent and logs containers (and kerghan, when KERGHAN_IMAGE carries a digest) run
# images holding the pinned digest in their RepoDigests, and that the
# MYSQL_LEGACY_IMAGE was not pulled.
#
# phpMyAdmin is off by default: in both variants no phpmyadmin container exists
# and its image (PHPMYADMIN_IMAGE) is not in the inner daemon. In the online
# image the test then recreates the container with COMPOSE_PROFILES=phpmyadmin
# and a second published port (127.0.0.1:$SMOKE_PHPMYADMIN_PORT), on the same
# data volume, and checks that the login page answers, that the container runs
# the pinned digest, that `kerghan` can log in and `root` is refused, and that
# /health.json still answers, also with phpMyAdmin stopped. It finally recreates
# the container without the profile and checks that phpMyAdmin is gone (container
# and port) and that the data is still there.
#
# The container gets a generated 48-character hex KERGHAN_MYSQL_PASSWORD (as a
# new `kerghan up` writes), so the backend, MySQL and the phpMyAdmin login are
# checked with a value other than the `kerghan` default. A caller-set
# KERGHAN_MYSQL_PASSWORD is kept.
#
# Env inputs (all optional):
#   IMAGE            tag to test           (default darthjee/kerghan-standalone:dev)
#   KERGHAN_VERSION  build arg             (default latest)
#   SMOKE_PORT       host port for port 80 (default 3080)
#   SKIP_BUILD       true to test an already-built IMAGE
#   SMOKE_PHPMYADMIN_PORT  host port for phpMyAdmin (default 3081, online only)
#   SMOKE_TIMEOUT    seconds to wait for /health.json (default 300)
#   SMOKE_PRELOAD_DIR  host folder of `docker save` tarballs mounted at
#                    /vault/images (Vault loads them before compose up), e.g.
#                    to test before the inner images are published. In the
#                    online image the digest references are still pulled, so
#                    this only stands in for darthjee/kerghan, and only in an
#                    unpinned build
#   SMOKE_EXPECT_OFFLINE  true when testing the offline image: /vault/.env is
#                    expected to be tag only and, after the first boot,
#                    COMPOSE_UP_ARGS must hold `--pull never` and the inner
#                    daemon must have the KERGHAN_IMAGE, MYSQL_IMAGE and
#                    TENT_IMAGE from /vault/.env, i.e. the stack started from the
#                    preloaded tarballs, plus the logs collector's LOGS_IMAGE
#                    (default false; the phpMyAdmin run is then skipped)
#
# It also mounts a host directory at /vault/logs with KERGHAN_FILE_LOGS=true and
# checks the collector: tent.log and kerghan.log appear (RFC 3339 timestamps,
# mode 600, owned by the current user, directory mode 700), a request path is
# logged, a killed collector comes back and keeps appending, and the files are
# appended to (not truncated) across a container restart.
#
# It also checks that the access log, in tent.log and in
# `docker compose logs tent`, records a request's path but no query string,
# Referer or HTTP Basic password (plain or base64-encoded), and that
# kerghan.log records a backend request's path but not its query string. It also
# checks that Apache error-log lines (Tent's own messages included), in tent.log
# and in `docker compose logs tent`, hold neither a request's Referer nor its
# query string.
#
# It also checks `kerghan make-admin`'s backend command in both variants: it
# registers a user, promotes it with `docker compose exec kerghan node
# dist/auth/cli/make-admin.js` and checks that the user's existing session (no
# new login) now reports an admin, that promoting again says "already an
# admin" and that an unknown user exits 4. The inner kerghan image must hold the
# command; an image published before it fails this check.
set -euo pipefail

IMAGE="${IMAGE:-darthjee/kerghan-standalone:dev}"
KERGHAN_VERSION="${KERGHAN_VERSION:-latest}"
SMOKE_PORT="${SMOKE_PORT:-3080}"
SMOKE_PHPMYADMIN_PORT="${SMOKE_PHPMYADMIN_PORT:-3081}"
SKIP_BUILD="${SKIP_BUILD:-false}"
SMOKE_TIMEOUT="${SMOKE_TIMEOUT:-300}"
SMOKE_PRELOAD_DIR="${SMOKE_PRELOAD_DIR:-}"
SMOKE_EXPECT_OFFLINE="${SMOKE_EXPECT_OFFLINE:-false}"

RUN_ID="$$-$(date +%s)"
CONTAINER="kerghan-standalone-smoke-$RUN_ID"
VOLUME="kerghan-standalone-smoke-data-$RUN_ID"
BASE_URL="http://127.0.0.1:$SMOKE_PORT"
PMA_URL="http://127.0.0.1:$SMOKE_PHPMYADMIN_PORT"
# HTTP Basic credentials sent by the access-log probe; never a real secret.
PROBE_CREDENTIALS="smoke:SMOKE_PASS_$RUN_ID"
SUCCESS=false
LOG_DIR=""

log() {
  printf '[smoke] %s\n' "$*"
}

fail() {
  printf '[smoke] FAILED: %s\n' "$*" >&2
  exit 1
}

cleanup() {
  if [ "$SUCCESS" != "true" ] && docker container inspect "$CONTAINER" >/dev/null 2>&1; then
    log "last container logs:"
    docker logs --tail 100 "$CONTAINER" 2>&1 || true
  fi
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  docker volume rm -f "$VOLUME" >/dev/null 2>&1 || true
  [ -z "$LOG_DIR" ] || rm -rf "$LOG_DIR"
}
trap cleanup EXIT

generate_secret() {
  docker run --rm alpine:3.24.4@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf sh -c 'head -c 32 /dev/urandom | base64'
}

# generate_password - prints a 48-character lowercase hex password, as
# `openssl rand -hex 24` does in the client.
generate_password() {
  docker run --rm alpine:3.24.4@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf sh -c 'head -c 24 /dev/urandom | od -An -tx1 | tr -d " \n"'
}

# Polls a URL until it answers 200 or the timeout elapses.
wait_for_200() {
  local url="$1" deadline code
  deadline=$(( $(date +%s) + SMOKE_TIMEOUT ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    if ! docker container inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null | grep -q true; then
      fail "container $CONTAINER is not running"
    fi
    code=$(curl -s -o /dev/null -w '%{http_code}' "$url" || true)
    if [ "$code" = "200" ]; then
      return 0
    fi
    sleep 5
  done
  fail "$url did not answer 200 within ${SMOKE_TIMEOUT}s (last: ${code:-none})"
}

# Asserts /health.json carries the identity marker and the release version. The
# body is Kerghan's own, so it is printed on a mismatch.
check_identity() {
  local url="$BASE_URL/health.json" body stripped version expected
  log "checking the identity marker in $url"
  body=$(curl -s --max-time 10 "$url" || true)
  stripped=$(printf '%s' "$body" | tr -d '[:space:]')
  case "$stripped" in
    *'"app":"kerghan"'*) ;;
    *) fail "$url has no \"app\":\"kerghan\" marker: $body" ;;
  esac
  version=$(printf '%s' "$stripped" \
    | sed -n 's/.*"version":"\([0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\)".*/\1/p')
  [ -n "$version" ] || fail "$url has no semver \"version\": $body"
  # The tag of KERGHAN_IMAGE in the image's /vault/.env is the inner tag.
  expected=$(vault_env_value KERGHAN_IMAGE)
  expected=${expected%@*}
  expected=${expected##*:}
  if printf '%s\n' "$expected" | grep -qE '^[0-9]+\.[0-9]+\.[0-9]+$'; then
    [ "$version" = "$expected" ] \
      || fail "$url reports version $version, expected $expected: $body"
  fi
}

# vault_env_value <name> - the value of <name> in the image's /vault/.env (read
# into vault_env).
vault_env_value() {
  printf '%s\n' "$vault_env" | sed -n "s/^$1=//p"
}

# pinned_ref <key> - the <repo>:<tag>@sha256:<digest> reference of <key> in the
# root `images` file.
pinned_ref() {
  local value
  value=$(sed -n "s/^$1=//p" images)
  [ -n "$value" ] || fail "the images file has no $1= entry"
  printf '%s\n' "$value"
}

# digest_ref <repo:tag@sha256:digest> - the <repo>@sha256:<digest> form, which is
# how a daemon names a pulled digest.
digest_ref() {
  local name=${1%@*}
  printf '%s@%s\n' "${name%:*}" "${1#*@}"
}

# check_env_image <variable> <images key> - the /vault/.env <variable> is the pin
# of <key>: with its digest in the online image, tag only in the offline one.
check_env_image() {
  local name="$1" key="$2" value expected shape
  value=$(vault_env_value "$name")
  expected=$(pinned_ref "$key")
  shape='^[^@ ]+:[^@ ]+@sha256:[0-9a-f]{64}$'
  if [ "$SMOKE_EXPECT_OFFLINE" = "true" ]; then
    expected=${expected%@*}
    shape='^[^@ ]+:[^@ ]+$'
  fi
  grep -qE "$shape" <<<"$value" \
    || fail "/vault/.env $name has the wrong shape: '$value' (expected to match $shape)"
  [ "$value" = "$expected" ] \
    || fail "/vault/.env $name is '$value', expected '$expected' (the $key= line of images)"
}

# Asserts /vault/.env KERGHAN_IMAGE is darthjee/kerghan:$KERGHAN_VERSION. The
# release pins it by digest in the online image; a local build without a digest
# leaves it unpinned, and the offline image never carries one.
check_kerghan_image() {
  local value shape
  value=$(vault_env_value KERGHAN_IMAGE)
  shape='^darthjee/kerghan:[^@: ]+(@sha256:[0-9a-f]{64})?$'
  if [ "$SMOKE_EXPECT_OFFLINE" = "true" ]; then
    shape='^darthjee/kerghan:[^@: ]+$'
  fi
  grep -qE "$shape" <<<"$value" \
    || fail "/vault/.env KERGHAN_IMAGE has the wrong shape: '$value' (expected to match $shape)"
  [ "${value%@*}" = "darthjee/kerghan:$KERGHAN_VERSION" ] \
    || fail "/vault/.env KERGHAN_IMAGE is '$value', expected the tag darthjee/kerghan:$KERGHAN_VERSION"
}

# Asserts /vault/.env holds the allowed entries only, with the pinned images.
check_vault_env() {
  local unexpected
  unexpected=$(printf '%s\n' "$vault_env" \
    | grep -vE '^(TENT_IMAGE|KERGHAN_IMAGE|LOGS_IMAGE|MYSQL_IMAGE|MYSQL_LEGACY_IMAGE|PHPMYADMIN_IMAGE)=' || true)
  [ -z "$unexpected" ] || fail "/vault/.env holds unexpected entries: $unexpected"
  check_kerghan_image
  check_env_image TENT_IMAGE tent
  check_env_image LOGS_IMAGE docker-cli
  check_env_image MYSQL_IMAGE mysql
  check_env_image MYSQL_LEGACY_IMAGE mysql-legacy
  check_env_image PHPMYADMIN_IMAGE phpmyadmin
}

inner_mysql() {
  docker exec -w /vault "$CONTAINER" \
    docker compose exec -T mysql mysql -ukerghan -p"${KERGHAN_MYSQL_PASSWORD:-kerghan}" kerghan \
    --batch --skip-column-names -e "$1" 2>/dev/null
}

# Asserts the offline image started from its preloaded tarballs: compose runs
# with --pull never and every inner image is already in the inner daemon.
check_offline() {
  local compose_args image
  log "checking the offline preload"
  compose_args=$(docker exec "$CONTAINER" printenv COMPOSE_UP_ARGS || true)
  case " $compose_args " in
    *" --pull never "*) ;;
    *) fail "COMPOSE_UP_ARGS is '${compose_args}', expected it to contain '--pull never'" ;;
  esac
  # check_vault_env made sure these hold the plain tags of the tarballs.
  for image in "$(vault_env_value KERGHAN_IMAGE)" "$(vault_env_value MYSQL_IMAGE)" \
    "$(vault_env_value TENT_IMAGE)" "$(vault_env_value LOGS_IMAGE)"; do
    docker exec "$CONTAINER" docker image inspect "$image" >/dev/null 2>&1 \
      || fail "inner image $image is missing from the inner daemon (not preloaded)"
  done
}

# check_repo_digest_ref <service> <repo:tag@sha256:digest> - check_ref_digest for
# a reference that carries a digest; skipped for one that does not.
check_repo_digest_ref() {
  case "$2" in
    *@sha256:*) check_ref_digest "$1" "$2" ;;
    *) log "skipping the $1 digest check: not pinned ($2)" ;;
  esac
}

# check_repo_digest <service> <images key> - check_ref_digest with the pin of
# <images key>.
check_repo_digest() {
  local pinned
  pinned=$(pinned_ref "$2")
  check_ref_digest "$1" "$pinned"
}

# check_env_repo_digest <service> <variable> - check_ref_digest with the
# reference <variable> holds in /vault/.env, for an image that is not in the
# `images` file. Skipped when it carries no digest (a local unpinned build).
check_env_repo_digest() {
  local service="$1" name="$2" value
  value=$(vault_env_value "$name")
  case "$value" in
    *@sha256:*) check_ref_digest "$service" "$value" ;;
    *) log "skipping the $service digest check: $name is not pinned ($value)" ;;
  esac
}

# check_ref_digest <service> <repo:tag@sha256:digest> - the image the running
# inner <service> container uses holds <repo>@<digest> in its RepoDigests.
check_ref_digest() {
  local service="$1" expected id image_id digests
  expected=$(digest_ref "$2")
  id=$(docker exec -w /vault "$CONTAINER" docker compose ps -q "$service") \
    || fail "docker compose ps -q $service failed"
  [ -n "$id" ] || fail "the inner $service service has no running container"
  image_id=$(docker exec "$CONTAINER" docker inspect -f '{{.Image}}' "$id") \
    || fail "could not inspect the inner $service container"
  digests=$(docker exec "$CONTAINER" docker image inspect \
    -f '{{range .RepoDigests}}{{println .}}{{end}}' "$image_id") \
    || fail "could not inspect the image of the inner $service container"
  grep -qxF -- "$expected" <<<"$digests" \
    || fail "the inner $service container does not run $expected (RepoDigests: ${digests:-none})"
}

# Asserts the online image's inner containers run the pinned bytes.
check_repo_digests() {
  log "checking that the inner containers run the pinned images"
  check_repo_digest mysql mysql
  check_repo_digest tent tent
  check_repo_digest logs docker-cli
  check_env_repo_digest kerghan KERGHAN_IMAGE
}

# check_not_pulled <variable> <what> - the image <variable> of /vault/.env is not
# in the inner daemon: <what> is a profile-gated service that a default run never
# starts. Both names are tried: a pull by digest leaves no tag behind.
check_not_pulled() {
  local ref image
  ref=$(vault_env_value "$1")
  for image in "$(digest_ref "$ref")" "${ref%@*}"; do
    if docker exec "$CONTAINER" docker image inspect "$image" >/dev/null 2>&1; then
      fail "$image was pulled on a fresh install; $2 must stay off"
    fi
  done
}

# A fresh install never starts mysql-legacy (profile migrate-mysql-9), so the
# online image must not have pulled it (#469).
check_legacy_not_pulled() {
  check_not_pulled MYSQL_LEGACY_IMAGE mysql-legacy
}

# inner_containers - the names of every inner container, running or not.
inner_containers() {
  docker exec "$CONTAINER" docker ps -a --format '{{.Names}}'
}

# check_phpmyadmin_absent - phpMyAdmin is off: no inner phpmyadmin container
# exists. Also, in the online image, its image was not pulled (the offline image
# never bundles it).
check_phpmyadmin_absent() {
  local names
  names=$(inner_containers) || fail "could not list the inner containers"
  if grep -q 'phpmyadmin' <<<"$names"; then
    fail "an inner phpmyadmin container exists while phpMyAdmin is off: $names"
  fi
  check_not_pulled PHPMYADMIN_IMAGE phpmyadmin
}

# file_mode <path> - permission bits in octal (GNU or BSD stat).
file_mode() {
  stat -c '%a' "$1" 2>/dev/null || stat -f '%Lp' "$1"
}

# file_owner <path> - numeric owner (GNU or BSD stat).
file_owner() {
  stat -c '%u' "$1" 2>/dev/null || stat -f '%u' "$1"
}

# poll_until <command> [args...] - runs it every second, up to ~10 s, until it
# succeeds. Returns 1 when it never does.
poll_until() {
  local _
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if "$@"; then
      return 0
    fi
    sleep 1
  done
  return 1
}

# has_log_line <file> <fixed string> - whether the file holds the string.
has_log_line() {
  [ -f "$1" ] && grep -qF -- "$2" "$1"
}

# wait_for_log_line <file> <fixed string> - polls up to ~10 s for the string.
wait_for_log_line() {
  poll_until has_log_line "$1" "$2" \
    || fail "$1 did not get a line containing '$2' within 10s"
}

# access_lines - filters stdin down to the access-log lines of the tent output,
# which also carries Apache error-log lines. The filter relies on the
# [<module>:<level>] tag of every error line (e.g. [php:notice], [core:error]),
# which both Apache's stock format and Tent's safe error-log format (Tent 1.5.0+)
# keep. Error lines are checked separately by check_error_log_redaction.
access_lines() {
  grep -vE '\[[a-z_0-9]+:[a-z]+\]' || true
}

# has_backend_probe <lines> - whether one line is the access line of the
# /health.json probe, identified by its User-Agent.
has_backend_probe() {
  local matches
  matches=$(grep -F -- "smoke-be-$RUN_ID" <<<"$1" || true)
  case "$matches" in
    *'"GET /health.json HTTP/'*) return 0 ;;
  esac
  return 1
}

# log_has_backend_probe <file> - whether the file holds that access line.
log_has_backend_probe() {
  has_backend_probe "$(access_lines < "$1")"
}

# check_access_lines <source> <tent output> <query probe path> <backend probe path>
# - the access lines hold the three probe requests (so the checks are not vacuous)
# and none of the values sent only in a query string, a Referer or a Basic
# password. Here-strings, not pipes: with pipefail, an early `grep -q` exit could
# hide a match.
check_access_lines() {
  local source="$1" path="$3" be_path="$4" lines basic probe marker
  lines=$(access_lines <<<"$2")
  for probe in "$path" "$be_path"; do
    grep -qF -- "\"GET $probe HTTP/" <<<"$lines" \
      || fail "$source has no access line for $probe"
  done
  has_backend_probe "$lines" \
    || fail "$source has no access line for the smoke-be-$RUN_ID /health.json request"
  # On the wire the Basic password only exists base64-encoded in the
  # Authorization header, so that is the form a format logging it would leak.
  basic=$(printf '%s' "$PROBE_CREDENTIALS" | base64 | tr -d '\r\n')
  [ -n "$basic" ] || fail "could not base64-encode the probe credentials"
  for marker in "SMOKE_QUERY_$RUN_ID" "SMOKE_REF_$RUN_ID" "SMOKE_PASS_$RUN_ID" \
    "$basic" "SMOKE_BE_$RUN_ID" "smoke.test"; do
    if grep -qF -- "$marker" <<<"$lines"; then
      fail "$source access log leaked '$marker'"
    fi
  done
}

# Asserts a request's query string, Referer and Basic password reach neither the
# Tent access log nor the backend log, while its path is still logged.
check_access_log_redaction() {
  local path="/smoke-logs-query-$RUN_ID" be_path="/smoke-be-$RUN_ID.json"
  local tent_log="$LOG_DIR/tent.log" kerghan_log="$LOG_DIR/kerghan.log" compose_logs
  log "checking that the access logs hold no query string, Referer or Basic password"
  curl -s -o /dev/null --max-time 10 \
    -H "Referer: https://smoke.test/secret?token=SMOKE_REF_$RUN_ID" \
    -u "$PROBE_CREDENTIALS" \
    "$BASE_URL$path?token=SMOKE_QUERY_$RUN_ID" || true
  # The User-Agent tells this access line apart from the earlier /health.json polls.
  curl -s -o /dev/null --max-time 10 -A "smoke-be-$RUN_ID" \
    "$BASE_URL/health.json?token=SMOKE_BE_$RUN_ID" || true
  # A .json path nothing else requests: Tent forwards it to the backend (which
  # answers 404 and logs it), so its backend log line can only be this request's.
  curl -s -o /dev/null --max-time 10 "$BASE_URL$be_path?token=SMOKE_BE_$RUN_ID" || true

  wait_for_log_line "$tent_log" "\"GET $path HTTP/"
  poll_until log_has_backend_probe "$tent_log" \
    || fail "$tent_log did not get the access line of the smoke-be-$RUN_ID /health.json request within 10s"
  wait_for_log_line "$tent_log" "\"GET $be_path HTTP/"
  check_access_lines "tent.log" "$(cat "$tent_log")" "$path" "$be_path"

  # Wait for the probe's own line before looking for its query string.
  wait_for_log_line "$kerghan_log" "$be_path"
  if grep -qF -- "SMOKE_BE_$RUN_ID" "$kerghan_log"; then
    fail "kerghan.log leaked 'SMOKE_BE_$RUN_ID'"
  fi

  # The path `kerghan compose logs tent` reads.
  compose_logs=$(docker exec -w /vault "$CONTAINER" docker compose logs --no-color tent 2>&1) \
    || fail "docker compose logs tent failed: $compose_logs"
  check_access_lines "docker compose logs tent" "$compose_logs" "$path" "$be_path"
}

# has_debug_line <lines> <path> - whether one line is a Tent [DEBUG] message
# naming <path>. Here-strings, not pipes (see check_access_lines).
has_debug_line() {
  local matches
  matches=$(grep -F -- "$2" <<<"$1" || true)
  grep -qF -- '[DEBUG]' <<<"$matches"
}

# log_has_debug_line <file> <path> - whether the file holds that line.
log_has_debug_line() {
  [ -f "$1" ] && has_debug_line "$(cat "$1")" "$2"
}

# check_error_lines <source> <tent output> <probe path> - the output holds the
# probe's [DEBUG] error line (so the check is not vacuous) and no line, error
# lines included, holds a value sent only in the Referer or the query string.
check_error_lines() {
  local source="$1" output="$2" path="$3" marker
  has_debug_line "$output" "$path" \
    || fail "$source has no [DEBUG] error line for $path"
  for marker in "SMOKE_ERR_REF_$RUN_ID" "SMOKE_ERR_Q_$RUN_ID" "smoke.test"; do
    if grep -qF -- "$marker" <<<"$output"; then
      fail "$source leaked '$marker': $(grep -F -- "$marker" <<<"$output" | head -n 1)"
    fi
  done
}

# Asserts a request's Referer and query string reach no line of the tent output,
# Apache error-log lines included. The probe is a request no standalone rule
# matches, so Tent's MissingRequestHandler logs it at LOG_LEVEL=debug (the
# default). Fragile: it stops producing a line if standalone ever sets Tent's
# LOG_LEVEL above debug, or if a Kerghan rule starts matching non-GET requests to
# arbitrary paths. TENT_ERROR_LOG_FORMAT=stock (the Referer suffix) makes this
# check fail, which is how it was shown to bite.
check_error_log_redaction() {
  local path="/smoke-err-$RUN_ID" tent_log="$LOG_DIR/tent.log" compose_logs
  log "checking that the error log holds no Referer or query string"
  curl -s -o /dev/null --max-time 10 -X POST \
    -H "Referer: https://smoke.test/secret?token=SMOKE_ERR_REF_$RUN_ID" \
    "$BASE_URL$path?token=SMOKE_ERR_Q_$RUN_ID" || true

  poll_until log_has_debug_line "$tent_log" "$path" \
    || fail "$tent_log did not get the [DEBUG] error line for $path within 10s"
  check_error_lines "tent.log" "$(cat "$tent_log")" "$path"

  compose_logs=$(docker exec -w /vault "$CONTAINER" docker compose logs --no-color tent 2>&1) \
    || fail "docker compose logs tent failed: $compose_logs"
  check_error_lines "docker compose logs tent" "$compose_logs" "$path"
}

# Asserts the collector wrote both files with the expected shape and rights.
check_log_files() {
  local name file bad
  log "checking the collected log files in $LOG_DIR"
  for name in tent kerghan; do
    file="$LOG_DIR/$name.log"
    wait_for_log_line "$file" ""
    [ -s "$file" ] || fail "$file is empty"
    [ "$(file_mode "$file")" = "600" ] || fail "$file is not mode 600"
    [ "$(file_owner "$file")" = "$(id -u)" ] || fail "$file is not owned by the current user"
    bad=$(grep -vE '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(Z|[+-][0-9:]+) ' "$file" | head -n 1 || true)
    [ -z "$bad" ] || fail "$file has a line without an RFC 3339 timestamp: $bad"
  done
  [ "$(file_mode "$LOG_DIR")" = "700" ] || fail "$LOG_DIR is not mode 700"
}

# smoke_post <path> <cookie value> <json body> - POSTs <body> to <path> with the
# Origin header OriginGuard expects, sending <cookie value> as the refresh_token
# cookie when it is not empty. Prints the response headers, a blank line and the
# body. The cookie is sent by hand, not through a cookie jar: the session
# cookies are Secure here (KERGHAN_COOKIE_SECURE is not set), which not every
# curl accepts over plain HTTP.
smoke_post() {
  local path="$1" cookie="$2" body="$3" args=()
  [ -z "$cookie" ] || args=(-H "Cookie: refresh_token=$cookie")
  printf '%s' "$body" | curl -s -i --max-time 20 -X POST "$BASE_URL$path" \
    -H "Origin: $BASE_URL" -H 'Content-Type: application/json' \
    ${args[@]+"${args[@]}"} --data-binary @-
}

# smoke_is_admin <cookie value> - prints true or false: the isAdmin answer of
# /auth/status.json for that session.
smoke_is_admin() {
  local response
  response=$(smoke_post /auth/status.json "$1" '{}' | tr -d '[:space:]')
  case "$response" in
    *'"loggedIn":true'*'"isAdmin":true'*) echo true ;;
    *'"loggedIn":true'*'"isAdmin":false'*) echo false ;;
    *) echo unknown ;;
  esac
}

# make_admin_cli <username> - runs the backend's make-admin CLI in the inner
# kerghan container, as the client does; prints its output and keeps its exit
# code.
make_admin_cli() {
  docker exec -w /vault "$CONTAINER" docker compose exec -T kerghan \
    node dist/auth/cli/make-admin.js "$1" </dev/null 2>&1
}

# check_make_admin - registers a user, promotes it with the make-admin CLI and
# checks that its existing session (no new login) now reports an admin, that a
# second promotion is a no-op and that an unknown user fails with exit 4.
# Never prints the cookie or the password.
check_make_admin() {
  local user="smoke-admin-$RUN_ID" password response cookie out rc
  password="Smoke-pw-$(date +%s)-$RUN_ID"
  log "checking kerghan make-admin on a registered user"
  response=$(smoke_post /auth/register.json "" \
    "{\"username\":\"$user\",\"email\":\"$user@example.com\",\"password\":\"$password\"}") \
    || fail "registering the make-admin user failed"
  cookie=$(printf '%s\n' "$response" | tr -d '\r' \
    | sed -n 's/^[Ss]et-[Cc]ookie: refresh_token=\([^;]*\).*/\1/p' | head -n 1)
  [ -n "$cookie" ] || fail "registering the make-admin user did not set a session cookie (status: $(printf '%s\n' "$response" | head -n 1 | tr -d '\r'))"
  [ "$(smoke_is_admin "$cookie")" = "false" ] || fail "the new user is not a plain, logged-in, non-admin user"

  rc=0
  out=$(make_admin_cli "$user") || rc=$?
  [ "$rc" -eq 0 ] || fail "make-admin on $user exited $rc: $out"
  case "$out" in
    *"is now an admin"*) ;;
    *) fail "make-admin on $user did not report the promotion: $out" ;;
  esac
  [ "$(smoke_is_admin "$cookie")" = "true" ] \
    || fail "the session of $user did not become an admin without a new login"

  rc=0
  out=$(make_admin_cli "$user") || rc=$?
  [ "$rc" -eq 0 ] || fail "a second make-admin on $user exited $rc: $out"
  case "$out" in
    *"already an admin"*) ;;
    *) fail "a second make-admin on $user did not say it is already an admin: $out" ;;
  esac

  rc=0
  out=$(make_admin_cli "no-such-user-$RUN_ID") || rc=$?
  [ "$rc" -eq 4 ] || fail "make-admin on an unknown user exited $rc instead of 4: $out"
}

# pma_field <page> <name> - the value of the hidden input <name> of a
# phpMyAdmin page.
pma_field() {
  printf '%s' "$1" | tr '\n' ' ' \
    | sed -n "s/.*name=\"$2\" value=\"\([^\"]*\)\".*/\1/p"
}

# pma_login <user> <password> - logs in through phpMyAdmin's login form with a
# cookie jar and the page's session and token fields, and prints the page it
# lands on. A page that still holds the login form means the login failed.
pma_login() {
  local jar page token set_session
  jar=$(mktemp)
  page=$(curl -s --max-time 30 -c "$jar" -b "$jar" "$PMA_URL/index.php?route=/") \
    || { rm -f "$jar"; fail "phpMyAdmin's login page did not answer"; }
  token=$(pma_field "$page" token)
  set_session=$(pma_field "$page" set_session)
  [ -n "$token" ] || { rm -f "$jar"; fail "phpMyAdmin's login page has no token field"; }
  curl -s --max-time 60 -L -c "$jar" -b "$jar" \
    --data-urlencode "set_session=$set_session" --data-urlencode "pma_username=$1" \
    --data-urlencode "pma_password=$2" --data-urlencode "server=1" \
    --data-urlencode "route=/" --data-urlencode "token=$token" \
    "$PMA_URL/index.php?route=/" || true
  rm -f "$jar"
}

# pma_logged_in <page> - the page is not the login form.
pma_logged_in() {
  case "$1" in
    *'name="pma_username"'*) return 1 ;;
  esac
  case "$1" in
    *phpMyAdmin*) return 0 ;;
  esac
  return 1
}

# check_phpmyadmin - recreates the container with phpMyAdmin on, on the same data
# volume, checks it, and recreates it without it (online image only).
check_phpmyadmin() {
  local password="${KERGHAN_MYSQL_PASSWORD:-kerghan}" page code names
  log "recreating $CONTAINER with phpMyAdmin on port $SMOKE_PHPMYADMIN_PORT"
  recreate_container -e COMPOSE_PROFILES=phpmyadmin -p "127.0.0.1:$SMOKE_PHPMYADMIN_PORT:8081"
  wait_for_200 "$BASE_URL/health.json"
  log "waiting for phpMyAdmin's login page (the first start pulls its image)"
  wait_for_200 "$PMA_URL/index.php"
  check_identity
  check_repo_digest_ref phpmyadmin "$(vault_env_value PHPMYADMIN_IMAGE)"

  log "checking that kerghan can log in to phpMyAdmin and root is refused"
  page=$(pma_login kerghan "$password")
  pma_logged_in "$page" || fail "kerghan could not log in to phpMyAdmin"
  page=$(pma_login root "$password")
  if pma_logged_in "$page"; then
    fail "root logged in to phpMyAdmin; AllowRoot must be false"
  fi

  log "stopping phpMyAdmin: Kerghan must keep answering"
  docker exec -w /vault "$CONTAINER" docker compose stop phpmyadmin >/dev/null \
    || fail "could not stop the inner phpmyadmin service"
  wait_for_200 "$BASE_URL/health.json"

  log "recreating $CONTAINER without phpMyAdmin, keeping the data volume"
  recreate_container
  wait_for_200 "$BASE_URL/health.json"
  names=$(inner_containers) || fail "could not list the inner containers"
  if grep -q 'phpmyadmin' <<<"$names"; then
    fail "the inner phpmyadmin container is still there after turning phpMyAdmin off: $names"
  fi
  code=$(curl -s -o /dev/null --max-time 5 -w '%{http_code}' "$PMA_URL/index.php" || true)
  [ "$code" = "000" ] || fail "port $SMOKE_PHPMYADMIN_PORT still answers ($code) with phpMyAdmin off"
  marker=$(inner_mysql "SELECT run_id FROM smoke_marker;" || true)
  [ "$marker" = "$RUN_ID" ] || fail "data did not survive turning phpMyAdmin off (marker: '${marker}')"
}

if [ "$SKIP_BUILD" != "true" ]; then
  log "building $IMAGE (KERGHAN_VERSION=$KERGHAN_VERSION)"
  docker build -f dockerfiles/kerghan_standalone/Dockerfile --target standalone \
    --build-arg KERGHAN_VERSION="$KERGHAN_VERSION" -t "$IMAGE" .
fi

log "checking that no env file or secret is baked into $IMAGE"
vault_env=$(docker run --rm --entrypoint sh "$IMAGE" -c 'cat /vault/.env')
check_vault_env
stray=$(docker run --rm --entrypoint sh "$IMAGE" -c \
  'find / -xdev \( -name ".env" -o -name ".env.*" -o -name "*.env" \) ! -path /vault/.env 2>/dev/null' || true)
[ -z "$stray" ] || fail "env files found in the image: $stray"
secret_vars=$(docker image inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$IMAGE" \
  | grep -E 'SECRET|_KEY|PASSWORD' || true)
[ -z "$secret_vars" ] || fail "secret-looking ENV baked into the image: $secret_vars"

log "generating test secrets"
KERGHAN_SECRET_KEY=$(generate_secret)
KERGHAN_INTEGRATIONS_KEY=$(generate_secret)
[ "$KERGHAN_SECRET_KEY" != "$KERGHAN_INTEGRATIONS_KEY" ] || fail "generated secrets are identical"
export KERGHAN_SECRET_KEY KERGHAN_INTEGRATIONS_KEY
if [ -z "${KERGHAN_MYSQL_PASSWORD:-}" ]; then
  KERGHAN_MYSQL_PASSWORD=$(generate_password)
fi
[[ "$KERGHAN_MYSQL_PASSWORD" != "kerghan" ]] || fail "the MySQL password is the default one"
export KERGHAN_MYSQL_PASSWORD

preload_args=()
if [ -n "$SMOKE_PRELOAD_DIR" ]; then
  [ -d "$SMOKE_PRELOAD_DIR" ] || fail "SMOKE_PRELOAD_DIR $SMOKE_PRELOAD_DIR is not a folder"
  preload_args=(-v "$(cd "$SMOKE_PRELOAD_DIR" && pwd):/vault/images:ro")
fi

LOG_DIR="$(mktemp -d)"

# start_container [docker run args...] - starts $CONTAINER on the data volume
# $VOLUME, with the extra arguments (e.g. the phpMyAdmin profile and port).
start_container() {
  docker run -d --privileged --name "$CONTAINER" ${preload_args[@]+"${preload_args[@]}"} \
    -v "$VOLUME:/var/lib/docker" -p "$SMOKE_PORT:80" \
    -v "$LOG_DIR:/vault/logs" -e KERGHAN_FILE_LOGS=true \
    -e KERGHAN_HOST_UID="$(id -u)" -e KERGHAN_HOST_GID="$(id -g)" \
    -e KERGHAN_SECRET_KEY -e KERGHAN_INTEGRATIONS_KEY -e KERGHAN_MYSQL_PASSWORD \
    -e FRONTEND_BASE_URL="$BASE_URL" \
    ${@+"$@"} \
    "$IMAGE" >/dev/null
}

# recreate_container [docker run args...] - stops $CONTAINER gracefully (Vault
# shuts the inner stack down), removes it and starts a new one on the same data
# volume.
recreate_container() {
  docker stop -t 60 "$CONTAINER" >/dev/null
  docker rm "$CONTAINER" >/dev/null
  start_container ${@+"$@"}
}

log "starting $CONTAINER on port $SMOKE_PORT"
start_container

log "waiting for $BASE_URL/health.json (first boot pulls images and initializes MySQL)"
wait_for_200 "$BASE_URL/health.json"
check_identity

if [ "$SMOKE_EXPECT_OFFLINE" = "true" ]; then
  check_offline
else
  # Skipped offline: a `docker load`ed image does not hold the pinned index
  # digest (no RepoDigests at all, or only the platform manifest digest).
  check_repo_digests
  check_legacy_not_pulled
fi
check_phpmyadmin_absent

log "checking the frontend at $BASE_URL/"
body=$(curl -s -w '\n%{http_code}' "$BASE_URL/")
code=$(printf '%s\n' "$body" | tail -n 1)
[ "$code" = "200" ] || fail "GET / answered $code"
printf '%s\n' "$body" | grep -q 'id="root"' || fail "GET / did not return the app's index.html"

log_path="/smoke-logs-$RUN_ID"
curl -s -o /dev/null "$BASE_URL$log_path" || true
wait_for_log_line "$LOG_DIR/tent.log" "$log_path"
check_log_files
check_access_log_redaction
check_error_log_redaction
check_make_admin

log "killing the collector; it must come back and keep appending"
docker exec -w /vault "$CONTAINER" docker compose exec -T logs pkill -f collect.sh >/dev/null 2>&1 || true
sleep 5
log_path2="/smoke-logs-after-collector-$RUN_ID"
curl -s -o /dev/null "$BASE_URL$log_path2" || true
wait_for_log_line "$LOG_DIR/tent.log" "$log_path2"

log "writing a marker row before the restart"
inner_mysql "CREATE TABLE IF NOT EXISTS smoke_marker (run_id VARCHAR(64)); INSERT INTO smoke_marker VALUES ('$RUN_ID');" \
  || fail "could not write the marker row"

log "restarting $CONTAINER with its data volume kept"
docker restart -t 60 "$CONTAINER" >/dev/null
wait_for_200 "$BASE_URL/health.json"

marker=$(inner_mysql "SELECT run_id FROM smoke_marker;" || true)
[ "$marker" = "$RUN_ID" ] || fail "data did not survive the restart (marker: '${marker}')"

wait_for_log_line "$LOG_DIR/tent.log" "$log_path"
wait_for_log_line "$LOG_DIR/tent.log" "$log_path2"

if [ "$SMOKE_EXPECT_OFFLINE" != "true" ]; then
  check_phpmyadmin
fi

SUCCESS=true
log "OK: $IMAGE boots, identifies as Kerghan on /health.json, serves /, promotes a user to admin with make-admin, keeps query strings, Referer and Basic passwords out of the access logs, and Referer and query strings out of the error log, and keeps data across a restart"
