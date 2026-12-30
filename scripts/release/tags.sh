#!/usr/bin/env bash
#
# Tagging of the merge commit, of scripts/release.sh. Meant to be SOURCED: it
# reads VERSION, ASSUME_YES (args.sh) and MERGE_COMMIT (merge.sh), and uses
# fail (preflight.sh).
#
# Sets RELEASE_STAGE.
# shellcheck disable=SC2034

# Output of git ls-remote --tags origin
REMOTE_TAGS=""

# Sets REMOTE_TAGS. A failed query stops the script: it is never read as "no
# tags".
read_remote_tags() {
  REMOTE_TAGS="$(git ls-remote --tags origin)" ||
    fail "Could not list the tags of origin."
}

# Prints the commit of <tag> in REMOTE_TAGS, the peeled one for an annotated
# tag, or nothing when origin does not have it.
remote_tag_commit() {
  local tag="$1" sha ref plain="" peeled=""

  while read -r sha ref; do
    case "$ref" in
      "refs/tags/$tag") plain="$sha" ;;
      "refs/tags/$tag^{}") peeled="$sha" ;;
    esac
  done <<<"$REMOTE_TAGS"

  printf '%s\n' "${peeled:-$plain}"
}

# Stops the script when <tag> is, on origin or locally, on a commit other than
# MERGE_COMMIT. An existing tag is never moved.
require_no_tag_conflict() {
  local tag="$1" commit

  commit="$(remote_tag_commit "$tag")"
  if [[ -n "$commit" && "$commit" != "$MERGE_COMMIT" ]]; then
    fail "The tag $tag on origin is on $commit, not on the merge commit $MERGE_COMMIT. Nothing was pushed."
  fi

  if git show-ref --verify --quiet "refs/tags/$tag"; then
    commit="$(git rev-parse --quiet --verify "refs/tags/$tag^{commit}")" ||
      commit="an object that is not a commit"
    [[ "$commit" == "$MERGE_COMMIT" ]] ||
      fail "The local tag $tag is on $commit, not on the merge commit $MERGE_COMMIT. Nothing was pushed."
  fi
}

# Returns when the push of <tag> is confirmed, or with --yes. Otherwise stops.
confirm_tag() {
  local tag="$1" answer=""

  if [[ "$ASSUME_YES" == "true" ]]; then
    return 0
  fi

  printf 'Push the tag %s on %s? It deploys and publishes. [y/N] ' "$tag" "$MERGE_COMMIT"

  if ! read -r answer; then
    echo
    fail "No input to read a confirmation from: $tag not pushed."
  fi

  case "$answer" in
    y | yes) return 0 ;;
    *) fail "Not confirmed: $tag not pushed." ;;
  esac
}

# Tags MERGE_COMMIT as VERSION and pushes the tag, unless origin already has it
# there.
tag_release() {
  # The merge commit is newer than the preflight fetch.
  git fetch --quiet origin || fail "git fetch from origin failed."

  read_remote_tags
  require_no_tag_conflict "$VERSION"

  if [[ -n "$(remote_tag_commit "$VERSION")" ]]; then
    echo "The tag $VERSION is already on origin."
    RELEASE_STAGE="tagged"
    return 0
  fi

  confirm_tag "$VERSION"

  if ! git show-ref --verify --quiet "refs/tags/$VERSION"; then
    git tag --no-sign "$VERSION" "$MERGE_COMMIT" ||
      fail "Could not create the tag $VERSION."
  fi

  git push --quiet --no-follow-tags origin "refs/tags/$VERSION" ||
    fail "The push of the tag $VERSION failed."

  RELEASE_STAGE="tagged"
  echo "Pushed the tag $VERSION."
}
