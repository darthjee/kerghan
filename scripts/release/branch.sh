#!/usr/bin/env bash
#
# The release branch of scripts/release.sh: version resolution and checks,
# branch, bump and commit. Meant to be SOURCED: it reads VERSION,
# VERSION_PATTERN and DRY_RUN (args.sh) and uses fail, stop and gh_retry
# (preflight.sh).
#
# Sets VERSION, RELEASE_BRANCH, BUMP_IN_PROGRESS and RELEASE_STAGE.
#
# It checks out other commits, so every script it needs must be sourced before
# it runs; bump_version.sh is deliberately the one of the checked out commit.
# shellcheck disable=SC2034

# Prints the "Next Release" version of the README on origin/main.
next_release_version() {
  git show origin/main:README.md |
    sed -n 's/.*\*\*Next Release:\*\* \[\([0-9][0-9.]*\)\].*/\1/p' |
    head -n 1
}

# Succeeds when version <a> is higher than version <b>.
version_greater() {
  local a1 a2 a3 b1 b2 b3

  IFS=. read -r a1 a2 a3 <<<"$1"
  IFS=. read -r b1 b2 b3 <<<"$2"

  if ((10#$a1 != 10#$b1)); then
    ((10#$a1 > 10#$b1))
  elif ((10#$a2 != 10#$b2)); then
    ((10#$a2 > 10#$b2))
  else
    ((10#$a3 > 10#$b3))
  fi
}

# Prints the highest X.Y.Z tag, or nothing when there is none.
latest_version_tag() {
  local tags tag latest=""

  tags="$(git tag --list)" || return 1

  while read -r tag; do
    [[ "$tag" =~ $VERSION_PATTERN ]] || continue
    if [[ -z "$latest" ]] || version_greater "$tag" "$latest"; then
      latest="$tag"
    fi
  done <<<"$tags"

  printf '%s\n' "$latest"
}

# Fills VERSION when omitted, and requires it to be higher than the latest tag.
resolve_version() {
  local latest

  if [[ -z "$VERSION" ]]; then
    VERSION="$(next_release_version)" ||
      fail "Could not read the README of origin/main."
    [[ "$VERSION" =~ $VERSION_PATTERN ]] ||
      fail "No valid \"Next Release\" version in the README of origin/main."
  fi

  latest="$(latest_version_tag)" || fail "Could not list the tags."

  if [[ -n "$latest" ]] && ! version_greater "$VERSION" "$latest"; then
    stop 2 "Version $VERSION is not higher than the latest tag, $latest."
  fi
}

# Stops when a previous release of VERSION left a branch or an open PR.
require_no_leftover() {
  local branch="release/$VERSION" open_pr

  if git show-ref --verify --quiet "refs/heads/$branch"; then
    fail "The local branch $branch already exists. Finish that release or delete it: git branch -D $branch"
  fi

  if git show-ref --verify --quiet "refs/remotes/origin/$branch"; then
    fail "The branch $branch already exists on origin. Finish that release or delete it: git push origin --delete $branch"
  fi

  open_pr="$(gh_retry pr list --head "$branch" --state open --json url --jq '.[].url')" ||
    fail "Could not list the open PRs of $branch."

  [[ -z "$open_pr" ]] ||
    fail "There is already an open release PR: $open_pr. Finish or close it."
}

# Creates release/VERSION from origin/main and checks it out.
create_release_branch() {
  git checkout --quiet --no-track -b "release/$VERSION" origin/main ||
    fail "Could not create release/$VERSION."
  RELEASE_BRANCH="release/$VERSION"
}

# Bumps the version files and commits them.
bump_and_commit() {
  local status=0

  BUMP_IN_PROGRESS="true"
  bash scripts/bump_version.sh "$VERSION" || fail "The version bump failed."

  git add -u || fail "git add failed."
  git diff --cached --quiet || status=$?

  case "$status" in
    0) fail "There is nothing to release: the bump changed nothing." ;;
    1) git commit --quiet -m "Release $VERSION" || fail "git commit failed." ;;
    *) fail "git diff failed." ;;
  esac

  BUMP_IN_PROGRESS="false"
  RELEASE_STAGE="committed"
}

# Prepares the release branch. Exits 0 afterwards on a dry run.
prepare_release_branch() {
  resolve_version
  require_no_leftover
  create_release_branch
  bump_and_commit

  if [[ "$DRY_RUN" == "true" ]]; then
    echo "Dry run: the release commit is on the local branch $RELEASE_BRANCH. Nothing was pushed."
    echo "Delete it before the next run: git branch -D $RELEASE_BRANCH"
    exit 0
  fi
}
