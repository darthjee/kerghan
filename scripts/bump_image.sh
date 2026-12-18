#!/usr/bin/env bash
# Owns every external container image pin. The single source of truth is the root
# `images` file, one `<key>=<repo>:<tag>@sha256:<digest>` line per image. Files
# that cannot read it hold synced copies, rewritten and verified here:
#
#   code copies   the full repo:tag@sha256:<digest>
#   prose copies  repo:tag (documentation, and full-line comments in code files)
#
# Usage: scripts/bump_image.sh <key> <tag>  pin <repo>:<tag> and sync every copy
#        scripts/bump_image.sh <key>        re-resolve the current tag (accept an upstream rebuild)
#        scripts/bump_image.sh --check      offline: verify the pins and every copy
#        scripts/bump_image.sh --drift      online: list the pins whose tag has moved
#
# <key> may be a comma separated list (tent,tent-test) for images that move in
# lockstep: all of them are written, or none.
#
# The digest is the one of the multi-arch index, or of the manifest when the tag
# has no index. Only --check runs without docker and jq.
#
# In the code copies, --check reports:
#   - a pinned repository referenced without the digest of its pin (tagged
#     anywhere; untagged where an image is expected: image:, FROM, --from=,
#     *IMAGE* variables, docker run / pull / create) or spelled with a Docker Hub
#     prefix (docker.io/, library/, ...);
#   - a digest pinned reference to a repository with no line in images;
#   - on image: lines (YAML) and FROM, COPY --from= and RUN --mount from=
#     (Dockerfiles), an image with no line in images and no ALLOWED_IMAGES entry.
# It does not see an unlisted image without a digest anywhere else (such as a
# docker run argument or a variable), nor one whose repository name comes from a
# variable.
#
# ROOT overrides the repository root (used by the bats suite).

set -euo pipefail

# Keys of the images that ship inside the standalone distribution: only a
# multi-arch (linux/amd64 and linux/arm64) tag can be pinned for them.
MULTI_ARCH_KEYS="tent mysql mysql-legacy docker-cli vault phpmyadmin"

# Images deliberately referenced without a pin, so accepted on image:, FROM and
# --from= lines: "<repo>" allows any tag, "<repo>:<tag>" only that reference.
ALLOWED_IMAGES=(
  # Built by this repository: the published base and app images, ...
  darthjee/kerghan-base
  darthjee/circleci_kerghan-base
  darthjee/production_kerghan-base
  darthjee/vite_kerghan-base
  darthjee/kerghan
  darthjee/dev_kerghan
  darthjee/kerghan-standalone
  # ... and the local tags compose builds from dockerfiles/.
  kerghan_bats_bash32
  kerghan_scripts_tests
  # Provided and updated by CircleCI.
  ubuntu-2204:current
  cimg/base:stable
  # Database UI of the development stack only (unpinned); the standalone one is the
  # pinned `phpmyadmin` key of images.
  phpmyadmin/phpmyadmin
)

# Files holding code copies, as globs relative to the repository root. A new image
# reference in any of them must be pinned.
CODE_GLOBS=(
  'docker-compose*.yml'
  '.circleci/*.yml'
  'Makefile'
  'dockerfiles/*/*'
  'bin/*.sh'
  'scripts/*.sh'
  '.claude/scripts/*.sh'
  'standalone/install.sh'
  'standalone/bin/*'
  'standalone/vault/docker-compose.yml'
  'standalone/vault/logs-collector/*.sh'
  'standalone/scripts/*.sh'
  'standalone/scripts/*/docker-compose.yml'
)

# Files holding prose copies, besides every Markdown file under docs/agents.
PROSE_GLOBS=(
  'README.md'
  'AGENTS.md'
  'CLAUDE.md'
  '.claude/agents/*.md'
)

# Never rewritten nor checked: historical or third party documents, and the
# security recheck pin, which names the image the recheck ran against and so only
# moves by hand.
PROSE_EXCLUDED='^docs/agents/(issues|plans|external)/|^docs/agents/architecture/security\.md$'

REPO_RE='^[a-z0-9]+([._-][a-z0-9]+)*(/[a-z0-9]+([._-][a-z0-9]+)*)*$'
TAG_RE='^[A-Za-z0-9_][A-Za-z0-9_.-]*$'
DIGEST_RE='^sha256:[0-9a-f]{64}$'
KEY_RE='^[a-z0-9]+(-[a-z0-9]+)*$'
KEYS_RE='^[a-z0-9]+(-[a-z0-9]+)*(,[a-z0-9]+(-[a-z0-9]+)*)*$'
TMP_SUFFIX=.bump_image.tmp

# Scans one file for references to the pinned repositories.
#   mode=check    prints "<file>:<line>: <problem>" for every bad reference
#   mode=rewrite  prints the file with the copies of one key rewritten to newtag
#                 (code) and newvalue, and writes the replacement count to counter
# Variables: table ("repo|tag|digest|key ..."), kind (code | prose), file, mode,
# in check mode allowlist (ALLOWED_IMAGES), and in rewrite mode repo_target,
# oldtag, newtag, newdigest, counter.
# shellcheck disable=SC2016 # awk program, nothing to expand
SCANNER='
BEGIN {
  yaml = (file ~ /\.ya?ml$/)
  dockerfile = (file ~ /(^|\/)[^\/]*[Dd]ockerfile[^\/]*$/)
  entries = split(allowlist, entry, " ")
  for (i = 1; i <= entries; i++) allowed[entry[i]] = 1
  rows = split(table, row, " ")
  for (i = 1; i <= rows; i++) {
    split(row[i], f, "|")
    if (!(f[1] in total)) repos[++nrepos] = f[1]
    n = ++total[f[1]]
    tags[f[1], n] = f[2]
    digests[f[1], n] = f[3]
    keys[f[1], n] = f[4]
  }
  replaced = 0
}

# The tag with its version numbers normalised: 1.4.0 and 9.9 are "0",
# 27.5.1-cli is "0-cli", 9.9.9-arm64 is "0-arm0" and latest stays "latest".
function shape(tag) {
  gsub(/[0-9]+(\.[0-9]+)*/, "0", tag)
  return tag
}

# Whether a tag found in prose or code is a copy of one of the pins of repo:
# suffixed tags (-arm64) and latest are not.
function is_versioned_copy(repo, tag,    i) {
  for (i = 1; i <= total[repo]; i++)
    if (tag == tags[repo, i] || shape(tag) == shape(tags[repo, i])) return 1
  return 0
}

function pins_of(repo,    i, list) {
  list = ""
  for (i = 1; i <= total[repo]; i++)
    list = list (i > 1 ? ", " : "") keys[repo, i] "=" repo ":" tags[repo, i]
  return list
}

# Left boundary: the repository name must not continue a longer word or path.
# The ":-" of a shell default value ${VAR:-repo} is a boundary.
function starts_reference(line, s,    c1, c2) {
  if (s == 1) return 1
  c1 = substr(line, s - 1, 1)
  c2 = s > 2 ? substr(line, s - 2, 1) : ""
  if (c1 == "-" && c2 == ":") return 1
  return c1 !~ /[A-Za-z0-9_.\/:@-]/
}

# The Docker Hub spelling ending prefix (a registry host and, for an official
# image, the library/ namespace), "" when there is none.
function hub_prefix(prefix, repo) {
  if (!index(repo, "/") &&
      match(prefix, /(((index|registry-1)\.)?docker\.io\/|registry\.hub\.docker\.com\/)?library\/$/))
    return substr(prefix, RSTART)
  if (match(prefix, /(((index|registry-1)\.)?docker\.io|registry\.hub\.docker\.com)\/$/))
    return substr(prefix, RSTART)
  return ""
}

# A repository name without its Docker Hub registry host and library/ namespace.
function bare_name(name) {
  sub(/^(((index|registry-1)\.)?docker\.io|registry\.hub\.docker\.com)\//, "", name)
  if (name ~ /^library\/[^\/]+$/) sub(/^library\//, "", name)
  return name
}

# Whether the text before a name is where a Dockerfile takes an image or the name
# of an earlier stage: FROM, COPY --from= or RUN --mount=...,from=.
function stage_position(prefix) {
  if (prefix ~ /^[ \t]*[Ff][Rr][Oo][Mm][ \t]+(--[^ \t]+[ \t]+)*["\047]?$/) return 1
  if (prefix ~ /^[ \t]*[Cc][Oo][Pp][Yy][ \t]+(--[^ \t]+[ \t]+)*--from=["\047]?$/) return 1
  return prefix ~ /^[ \t]*[Rr][Uu][Nn][ \t]+(--[^ \t]+[ \t]+)*--mount=([^ \t]*,)?from=["\047]?$/
}

# Whether the text before a repository name puts it where an image is expected:
# an image: key, a FROM line or --from= source, an *IMAGE* variable, or the image
# argument of docker run / pull / create.
function image_position(prefix,    rest, found, count, token, i, wants_value) {
  if (prefix ~ /^[ \t]*(-[ \t]+)?image:[ \t]+["\047]?(\$\{[A-Za-z0-9_]+:?-)?$/) return 1
  if (stage_position(prefix)) return 1
  if (prefix ~ /^[ \t]*(-[ \t]+)?[A-Z0-9_]*IMAGE[A-Z0-9_]*:[ \t]+["\047]?$/) return 1
  if (prefix ~ /(IMAGE|image)[A-Za-z0-9_]*(=|:-)["\047]?(\$\{[A-Za-z0-9_]+:-)?$/) return 1

  rest = prefix
  found = 0
  while (match(rest, /docker[ \t]+(container[ \t]+|image[ \t]+)?(run|pull|create)[ \t]/)) {
    rest = substr(rest, RSTART + RLENGTH)
    found = 1
  }
  if (!found) return 0
  sub(/["\047]$/, "", rest)
  count = split(rest, token, /[ \t]+/)
  wants_value = 0
  for (i = 1; i <= count; i++) {
    if (token[i] == "") continue
    if (wants_value) { wants_value = 0; continue }
    if (token[i] ~ /\[@\]/) continue
    if (token[i] !~ /^-/) return 0
    if (token[i] ~ /^(-v|-e|-p|-w|-u|-h|-l|-m|-a|--volume|--env|--env-file|--name|--publish|--workdir|--entrypoint|--platform|--network|--mount|--user|--hostname|--add-host|--label|--cap-add|--cap-drop|--security-opt|--tmpfs|--pull|--memory|--cpus|--restart|--link|--device|--runtime|--pid|--ipc|--shm-size|--log-driver|--log-opt|--ulimit|--dns|--gpus|--volumes-from|--expose)$/)
      wants_value = 1
  }
  return !wants_value
}

# Official images have short names (mysql, bash, docker, alpine) that are also
# service names, commands and user names, so name:word only counts as an image
# reference when the word looks like a tag. 3 to 5 digit numbers are ports.
function plausible_tag(tag) {
  if (tag ~ /^[0-9][0-9][0-9][0-9]?[0-9]?$/) return 0
  if (tag ~ /^v?[0-9]/) return 1
  return tag ~ /^(latest|lts|cli|dind|alpine|stable|edge|slim|oracle|oraclelinux[0-9]*|bookworm|bullseye|innovation|rolling)([-.].*)?$/
}

function report(message) {
  printf "%s:%d: %s\n", file, NR, message
}

function check_reference(repo, tag, digest,    i) {
  if (prose) {
    if (!is_versioned_copy(repo, tag)) return
    for (i = 1; i <= total[repo]; i++)
      if (tag == tags[repo, i] && (digest == "" || digest == digests[repo, i])) return
    report("prose copy " repo ":" tag (digest == "" ? "" : "@" digest) " differs from " pins_of(repo))
    return
  }
  if (digest == "") {
    report("unpinned reference " repo ":" tag " (expected repo:tag@sha256:<digest>, see " pins_of(repo) ")")
    return
  }
  for (i = 1; i <= total[repo]; i++)
    if (tag == tags[repo, i] && digest == digests[repo, i]) return
  report("code copy " repo ":" tag "@" digest " differs from " pins_of(repo))
}

# Rewrite mode: the replacement for a reference, or "" to keep it as it is.
# A repository shared by several keys only moves the copies of the current tag of
# the bumped key; otherwise stale copies of the same shape are healed too.
function replacement(repo, tag) {
  if (tag != oldtag) {
    if (total[repo] > 1) return ""
    if (shape(tag) != shape(oldtag) && shape(tag) != shape(newtag)) return ""
  }
  if (prose) return repo ":" newtag
  return repo ":" newtag "@" newdigest
}

# A pinned repository spelled with a Docker Hub prefix: never a valid copy.
function report_hub(name, repo, tag, digest,    wanted) {
  wanted = repo ":" tag "@sha256:<digest>, see " pins_of(repo)
  if (digest == "")
    report("unpinned reference " name ":" tag " (write it as " wanted ")")
  else
    report("non-canonical reference " name ":" tag "@" digest " (write it without the Docker Hub prefix, as " wanted ")")
}

# Handles every reference to repo in line, returning the line (rewritten in
# rewrite mode). A reference spelled with a Docker Hub prefix is only reported,
# in code: it is never rewritten.
function scan(line, repo, carry,    done, rest, at, s, prefix, before, hub, tail, tag, digest, size, next1, new) {
  done = ""
  rest = line
  while ((at = index(rest, repo)) > 0) {
    s = length(done) + at
    prefix = done substr(rest, 1, at - 1)
    done = prefix repo
    rest = substr(rest, at + length(repo))
    # before is the text preceding the whole reference, hub prefix included.
    hub = ""
    before = prefix
    if (!starts_reference(prefix repo, s)) {
      if (mode != "check" || prose) continue
      hub = hub_prefix(prefix, repo)
      if (hub == "") continue
      before = substr(prefix, 1, length(prefix) - length(hub))
      if (!starts_reference(before hub repo, length(before) + 1)) continue
    }

    if (substr(rest, 1, 1) == ":") {
      tail = substr(rest, 2)
      if (tail ~ /^["\047]?(\$|<<)/) {
        if (mode == "check" && !prose && (hub != "" || index(repo, "/") || image_position(carry before)))
          report("unpinned reference " hub repo " with a variable tag (code copies need repo:tag@sha256:<digest>)")
        continue
      }
      if (!match(tail, /^[A-Za-z0-9_][A-Za-z0-9_.-]*/)) continue
      tag = substr(tail, 1, RLENGTH)
      sub(/[.-]+$/, "", tag)
      tail = substr(tail, length(tag) + 1)
      digest = ""
      size = length(tag) + 1
      if (match(tail, /^@sha256:[0-9a-f]+/)) {
        digest = substr(tail, 2, RLENGTH - 1)
        size += RLENGTH
        tail = substr(tail, RLENGTH + 1)
      }
      next1 = substr(tail, 1, 1)
      if (next1 == "$") {
        if (mode == "check" && !prose)
          report("unpinned reference " hub repo " with a variable tag (code copies need repo:tag@sha256:<digest>)")
        continue
      }
      if (next1 == ":" || next1 == "/") continue
      if (hub != "") {
        report_hub(hub repo, repo, tag, digest)
        continue
      }
      if (!index(repo, "/") && digest == "" && !plausible_tag(tag) && !image_position(carry before)) continue

      if (mode == "check") {
        check_reference(repo, tag, digest)
        continue
      }
      new = replacement(repo, tag)
      if (new == "" || new == repo substr(rest, 1, size)) continue
      done = prefix new
      rest = substr(rest, size + 1)
      replaced++
      continue
    }

    if (mode != "check" || prose) continue
    next1 = substr(rest, 1, 1)
    if (next1 ~ /[A-Za-z0-9_\/-]/) continue
    if (next1 == "." && substr(rest, 2, 1) ~ /[A-Za-z0-9]/) continue
    if (next1 == "@") {
      if (rest ~ /^@sha256:/) report("digest-only reference " hub repo " (expected repo:tag@sha256:<digest>)")
      continue
    }
    # An earlier build stage may carry the name of a repository.
    if (hub == "" && dockerfile && (tolower(repo) in stages) && stage_position(carry before)) continue
    if (image_position(carry before))
      report("unpinned reference " hub repo " (no tag nor digest, see " pins_of(repo) ")")
  }
  return done rest
}

# Digest pinned references to repositories that have no line in images.
function report_unknown(line,    rest, found, repo, start, offset) {
  rest = line
  offset = 0
  while (match(rest, /[a-z0-9][a-z0-9._\/-]*(:[A-Za-z0-9_][A-Za-z0-9_.-]*)?@sha256:[0-9a-f]+/)) {
    found = substr(rest, RSTART, RLENGTH)
    start = offset + RSTART
    offset += RSTART + RLENGTH - 1
    rest = substr(rest, RSTART + RLENGTH)
    repo = found
    sub(/@.*/, "", repo)
    sub(/:.*/, "", repo)
    if (repo in total) continue
    # scan() already reports a pinned repository spelled with a Docker Hub prefix.
    if ((bare_name(repo) in total) && starts_reference(line, start)) continue
    report("pinned reference to " repo ", which has no line in images")
  }
}

# An image named on an image:, FROM or --from= line whose repository has no line
# in images: it must be in the allowlist. Pinned repositories are left to scan(),
# digest references to report_unknown(). Nothing can be said of a repository
# name that comes from a variable or a CircleCI parameter.
function check_listed(ref,    name, tag) {
  gsub(/["\047]/, "", ref)
  # The literal default of ${VAR:-image}.
  if (ref ~ /^\$\{[A-Za-z0-9_]+:?-.*\}$/) {
    sub(/^\$\{[A-Za-z0-9_]+:?-/, "", ref)
    sub(/\}$/, "", ref)
  }
  # Empty, scratch, a stage number, a parameter, or YAML syntax (alias, flow
  # collection, block scalar).
  if (ref == "" || ref == "scratch" || ref ~ /^[0-9]+$/ || ref ~ /^(<<|\*|\[|\{|\||>)/) return
  if (ref ~ /@sha256:/) return
  name = ref
  gsub(/\$\{[^}]*\}|\$[A-Za-z0-9_]+/, "$", name)
  tag = ""
  if (match(name, /:[^\/:]*$/)) {
    tag = substr(name, RSTART)
    name = substr(name, 1, RSTART - 1)
  }
  if (index(name, "$") || index(name, "<<")) return
  name = bare_name(name)
  if ((name in total) || (name in allowed) || ((name tag) in allowed)) return
  report("unlisted image " ref " (pin it in images, or allow it in ALLOWED_IMAGES of scripts/bump_image.sh)")
}

# check_listed for the image of the leading flag --from= or --mount=...,from=,
# unless it names an earlier stage.
function check_source(source) {
  if (!(tolower(source) in stages)) check_listed(source)
}

# Checks the image sources of one logical line (continuations joined): the
# image: value of a YAML file, or the FROM, COPY --from= and RUN --mount from=
# of a Dockerfile, whose stage names are recorded on the way.
function check_positions(text,    word, count, i, value, instruction) {
  if (yaml) {
    if (!match(text, /^[ \t]*(-[ \t]+)?image:[ \t]+/)) return
    value = substr(text, RLENGTH + 1)
    sub(/^&[^ \t]+[ \t]+/, "", value)
    sub(/[ \t].*/, "", value)
    if (value !~ /^#/) check_listed(value)
    return
  }
  if (!dockerfile) return

  sub(/^[ \t]+/, "", text)
  count = split(text, word, /[ \t]+/)
  instruction = toupper(word[1])
  if (instruction != "FROM" && instruction != "COPY" && instruction != "RUN") return

  # Only the flags right after the instruction belong to it.
  for (i = 2; i <= count && word[i] ~ /^--/; i++) {
    value = word[i]
    gsub(/["\047]/, "", value)
    if (instruction == "COPY" && sub(/^--from=/, "", value)) check_source(value)
    if (instruction == "RUN" && sub(/^--mount=([^ \t]*,)?from=/, "", value)) {
      sub(/,.*/, "", value)
      check_source(value)
    }
  }

  if (instruction == "FROM" && i <= count) {
    check_source(word[i])
    if (toupper(word[i + 1]) == "AS") stages[tolower(word[i + 2])] = 1
  }
}

{
  line = $0
  prose = (kind == "prose" || line ~ /^[ \t]*#/)
  continued = (!prose && line ~ /\\$/)

  if (mode == "check") {
    for (r = 1; r <= nrepos; r++) scan(line, repos[r], carry)
    if (!prose) {
      report_unknown(line)
      if (!continued) check_positions(carry line)
    }
  } else {
    line = scan(line, repo_target, carry)
    print line
  }

  # A command continued over several lines keeps its image position context.
  if (continued) {
    piece = $0
    sub(/\\$/, " ", piece)
    carry = carry piece
  } else if (!(prose && dockerfile)) {
    # A comment does not end a continued Dockerfile instruction.
    carry = ""
  }
}

END {
  if (mode == "rewrite") print replaced > counter
}
'

usage() {
  echo "Usage: $0 <key>[,<key>...] [<tag>] | --check | --drift" >&2
}

die() {
  echo "Error: $1" >&2
  exit 1
}

# Reference parsing of <repo>:<tag>[@sha256:<digest>] (no registry port).
ref_name() { echo "${1%@*}"; }
ref_repo() {
  local name=${1%@*}
  echo "${name%:*}"
}
ref_tag() {
  local name=${1%@*}
  case "$name" in
    *:*) echo "${name##*:}" ;;
  esac
}
ref_digest() {
  case "$1" in
    *@*) echo "${1##*@}" ;;
  esac
}

require_pins_file() {
  [ -f "$ROOT/images" ] || die "images not found under $ROOT"
}

pin_keys() {
  sed -n 's/^\([a-z0-9-]*\)=.*/\1/p' "$ROOT/images"
}

pin_value() {
  grep "^$1=" "$ROOT/images" | sed -e "s/^$1=//"
}

# Prints "<kind> <path relative to the root>" for every file holding copies.
copy_files() {
  local glob
  local file
  local relative

  for glob in "${CODE_GLOBS[@]}"; do
    # shellcheck disable=SC2086 # the glob must expand
    for file in "$ROOT"/$glob; do
      case "$file" in
        *.dockerignore | *"$TMP_SUFFIX") continue ;;
      esac
      [ -f "$file" ] || continue
      echo "code ${file#"$ROOT"/}"
    done
  done

  {
    for glob in "${PROSE_GLOBS[@]}"; do
      # shellcheck disable=SC2086 # the glob must expand
      for file in "$ROOT"/$glob; do
        [ -f "$file" ] || continue
        echo "${file#"$ROOT"/}"
      done
    done

    if [ -d "$ROOT/docs/agents" ]; then
      find "$ROOT/docs/agents" -type f -name '*.md' | sort | while IFS= read -r file; do
        echo "${file#"$ROOT"/}"
      done
    fi
  } | while IFS= read -r relative; do
    echo "$relative" | grep -qE "$PROSE_EXCLUDED" || echo "prose $relative"
  done
}

# "repo|tag|digest|key" for every images line that parses, space separated.
pin_table() {
  local key
  local value
  local table=""

  for key in $(pin_keys); do
    value=$(pin_value "$key" | head -n 1)
    [[ "$(ref_repo "$value")" =~ $REPO_RE ]] || continue
    [[ "$(ref_tag "$value")" =~ $TAG_RE ]] || continue
    table="$table $(ref_repo "$value")|$(ref_tag "$value")|$(ref_digest "$value")|$key"
  done

  echo "${table# }"
}

# Prints every problem of the images file itself.
check_pins_file() {
  local line
  local number=0
  local key
  local value
  local seen=" "
  local names=" "

  while IFS= read -r line || [ -n "$line" ]; do
    number=$((number + 1))
    [ -n "$line" ] || continue
    key=${line%%=*}
    value=${line#*=}

    if [[ "$line" != *=* ]] || ! [[ "$key" =~ $KEY_RE ]] ||
      [[ "$value" != *@* ]] ||
      ! [[ "$(ref_repo "$value")" =~ $REPO_RE ]] ||
      ! [[ "$(ref_tag "$value")" =~ $TAG_RE ]] ||
      ! [[ "$(ref_digest "$value")" =~ $DIGEST_RE ]]; then
      echo "images:$number: malformed pin '$line' (expected <key>=<repo>:<tag>@sha256:<64 hex>)"
      continue
    fi

    case "$seen" in
      *" $key "*) echo "images:$number: duplicated key $key" ;;
    esac
    seen="$seen$key "

    # Two keys on one repo:tag would make their copies indistinguishable.
    case "$names" in
      *" $(ref_name "$value") "*)
        echo "images:$number: $(ref_name "$value") is already pinned by another key"
        ;;
    esac
    names="$names$(ref_name "$value") "
  done <"$ROOT/images"
}

check() {
  local table
  local kind
  local file
  local problems

  require_pins_file
  table=$(pin_table)

  problems=$(
    check_pins_file
    copy_files | while read -r kind file; do
      # errexit does not reach command substitutions: a failed scan is a problem.
      awk -v table="$table" -v kind="$kind" -v file="$file" -v mode=check \
        -v allowlist="${ALLOWED_IMAGES[*]}" \
        "$SCANNER" "$ROOT/$file" || echo "$file: could not be scanned"
    done
  )

  if [ -n "$problems" ]; then
    echo "$problems" >&2
    echo "$(echo "$problems" | wc -l | tr -d ' ') pin problem(s). images is the source of truth;" \
      "run scripts/bump_image.sh <key> [<tag>] to sync the copies." >&2
    exit 1
  fi

  echo "Every pin in images is well-formed and every copy matches."
}

require_tools() {
  local tool

  for tool in docker jq; do
    command -v "$tool" >/dev/null 2>&1 || die "$tool is required"
  done
}

# Prints the manifest (an index, or a single manifest) of <repo>:<tag> as JSON.
inspect_manifest() {
  docker buildx imagetools inspect "$1" --format '{{json .Manifest}}'
}

manifest_digest() {
  jq -r '.digest // empty'
}

# Succeeds when the JSON on stdin is an index with both standalone platforms.
# Attestations (unknown/unknown) never match and variants are ignored.
is_multi_arch() {
  jq -e '[.manifests[]? | select(.platform.os == "linux") | .platform.architecture]
         | (index("amd64") != null) and (index("arm64") != null)' >/dev/null
}

STAGED=()
SCRATCH=""

discard_staged() {
  local file

  for file in ${STAGED[@]+"${STAGED[@]}"}; do
    rm -f "$file$TMP_SUFFIX"
  done
  [ -z "$SCRATCH" ] || rm -rf "$SCRATCH"
}

# stage <file> <content file>: writes <file>$TMP_SUFFIX, with the mode of <file>,
# to be moved over <file> by commit_staged.
stage() {
  STAGED+=("$1")
  cp -p "$1" "$1$TMP_SUFFIX"
  cat "$2" >"$1$TMP_SUFFIX"
}

commit_staged() {
  local file

  for file in ${STAGED[@]+"${STAGED[@]}"}; do
    mv "$file$TMP_SUFFIX" "$file"
    echo "  updated ${file#"$ROOT"/}"
  done
  STAGED=()
}

# The bumps of one run: parallel arrays filled by plan_bump.
BUMP_KEYS=()
BUMP_REPOS=()
BUMP_OLDTAGS=()
BUMP_TAGS=()
BUMP_REFS=()

# plan_bump <key> <tag>: validates <key> and resolves the tag it moves to (its
# current one when <tag> is empty), writing nothing.
plan_bump() {
  local key=$1
  local tag=$2
  local current
  local repo
  local oldtag
  local planned
  local other
  local value
  local ref
  local manifest
  local digest

  grep -q "^$key=" "$ROOT/images" || die "images has no $key= line"
  [ "$(grep -c "^$key=" "$ROOT/images")" -eq 1 ] || die "images has several $key= lines"

  current=$(pin_value "$key")
  repo=$(ref_repo "$current")
  oldtag=$(ref_tag "$current")
  [[ "$repo" =~ $REPO_RE ]] && [[ "$oldtag" =~ $TAG_RE ]] ||
    die "the $key= line of images is not a <repo>:<tag> reference: '$current'"
  [ -n "$tag" ] || tag=$oldtag

  for planned in ${BUMP_REPOS[@]+"${BUMP_REPOS[@]}"}; do
    [ "$planned" != "$repo" ] || die "keys of one repository ($repo) must be bumped one at a time"
  done

  for other in $(pin_keys); do
    [ "$other" != "$key" ] || continue
    value=$(ref_name "$(pin_value "$other")")
    if [ "$value" = "$repo:$tag" ] || [ "$value" = "$repo:$oldtag" ]; then
      die "$other already pins $value: two keys cannot share a tag, their copies could not be told apart"
    fi
  done

  ref="$repo:$tag"
  manifest=$(inspect_manifest "$ref") || die "cannot inspect $ref"
  digest=$(echo "$manifest" | manifest_digest) || die "cannot read the manifest of $ref"
  [[ "$digest" =~ $DIGEST_RE ]] || die "no digest found for $ref"

  case " $MULTI_ARCH_KEYS " in
    *" $key "*)
      echo "$manifest" | is_multi_arch ||
        die "$ref must be a multi-arch tag with linux/amd64 and linux/arm64 manifests: $key ships in the standalone image"
      ;;
  esac

  echo "$key: $current -> $ref@$digest"

  BUMP_KEYS+=("$key")
  BUMP_REPOS+=("$repo")
  BUMP_OLDTAGS+=("$oldtag")
  BUMP_TAGS+=("$tag")
  BUMP_REFS+=("$ref@$digest")
}

# bump <key>[,<key>...] [<tag>]: moves every key to <tag> (or refreshes its own),
# writing all of their pins and copies, or nothing at all.
bump() {
  local keys
  local tag=${2:-}
  local key
  local table
  local files
  local kind
  local file
  local source
  local output
  local counter
  local i

  require_pins_file
  require_tools

  IFS=, read -r -a keys <<<"$1"
  for key in "${keys[@]}"; do
    plan_bump "$key" "$tag"
  done

  table=$(pin_table)
  files=$(copy_files)
  # Nothing is moved into place before every file was rewritten successfully.
  trap discard_staged EXIT
  SCRATCH=$(mktemp -d "${TMPDIR:-/tmp}/bump_image.XXXXXX")
  output="$SCRATCH/output"
  counter="$SCRATCH/counter"

  cp "$ROOT/images" "$SCRATCH/images"
  for ((i = 0; i < ${#BUMP_KEYS[@]}; i++)); do
    sed -e "s#^${BUMP_KEYS[$i]}=.*#${BUMP_KEYS[$i]}=${BUMP_REFS[$i]}#" "$SCRATCH/images" >"$output"
    mv "$output" "$SCRATCH/images"
  done
  cmp -s "$ROOT/images" "$SCRATCH/images" || stage "$ROOT/images" "$SCRATCH/images"

  while read -r kind file; do
    [ -n "$file" ] || continue
    source="$ROOT/$file"

    for ((i = 0; i < ${#BUMP_KEYS[@]}; i++)); do
      grep -qF -- "${BUMP_REPOS[$i]}:" "$source" || continue
      awk -v table="$table" -v kind="$kind" -v file="$file" -v mode=rewrite \
        -v repo_target="${BUMP_REPOS[$i]}" -v oldtag="${BUMP_OLDTAGS[$i]}" \
        -v newtag="${BUMP_TAGS[$i]}" -v newdigest="$(ref_digest "${BUMP_REFS[$i]}")" \
        -v counter="$counter" \
        "$SCANNER" "$source" >"$output"
      [ "$(cat "$counter")" -gt 0 ] || continue
      mv "$output" "$SCRATCH/rewritten"
      source="$SCRATCH/rewritten"
    done

    [ "$source" != "$ROOT/$file" ] || continue
    # awk always ends the last line: keep a file without a final newline as it was.
    if [ -n "$(tail -c 1 "$ROOT/$file")" ]; then
      printf '%s' "$(cat "$source")" >"$output"
      source="$output"
    fi
    stage "$ROOT/$file" "$source"
  done <<<"$files"

  commit_staged
  echo "Done."
}

drift() {
  local key
  local value
  local ref
  local pinned
  local digest
  local stale=0

  require_pins_file
  require_tools

  for key in $(pin_keys); do
    value=$(pin_value "$key" | head -n 1)
    ref=$(ref_name "$value")
    pinned=$(ref_digest "$value")

    if ! digest=$(inspect_manifest "$ref" </dev/null | manifest_digest) || ! [[ "$digest" =~ $DIGEST_RE ]]; then
      echo "$key: cannot resolve $ref"
      stale=1
    elif [ "$digest" != "$pinned" ]; then
      echo "$key: pinned ${pinned:-nothing}, tag now $digest"
      stale=1
    fi
  done

  if [ "$stale" -ne 0 ]; then
    echo "Some pins differ from their tags or could not be resolved." \
      "Bump deliberately with scripts/bump_image.sh <key>." >&2
    exit 1
  fi

  echo "Every pin matches its tag."
}

[ $# -ge 1 ] || {
  usage
  exit 1
}

ROOT="${ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"

case "$1" in
  --check | --drift)
    [ $# -eq 1 ] || {
      usage
      exit 1
    }
    if [ "$1" = "--check" ]; then check; else drift; fi
    ;;
  *)
    if [ $# -gt 2 ] || ! [[ "$1" =~ $KEYS_RE ]]; then
      usage
      exit 1
    fi
    if [ $# -eq 2 ] && ! [[ "$2" =~ $TAG_RE ]]; then
      echo "Error: '$2' is not a valid image tag" >&2
      usage
      exit 1
    fi
    bump "$1" "${2:-}"
    ;;
esac
