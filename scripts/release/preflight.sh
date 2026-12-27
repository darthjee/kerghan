#!/usr/bin/env bash
#
# Preflight, failure reporting and checkout restore of scripts/release.sh.
# Meant to be SOURCED: it reads ROOT and VERSION (args.sh).
#
# Sets POLL_INTERVAL, POLL_TIMEOUT, PR_URL, RELEASE_STAGE, ORIGINAL_REF,
# ORIGINAL_DETACHED, RELEASE_BRANCH and BUMP_IN_PROGRESS, read and updated by
# the other sourced scripts.
# shellcheck disable=SC2034

# Seconds between two queries, and the longest a wait may take. The variables
# exist for the tests.
POLL_INTERVAL="${RELEASE_POLL_INTERVAL:-30}"
POLL_TIMEOUT="${RELEASE_POLL_TIMEOUT:-1800}"

# URL of the release PR
PR_URL=""

# How far the release got: "", "committed", "pushed", "merged" or "tagged"
RELEASE_STAGE=""

# Branch (or commit, when detached) the user had checked out
ORIGINAL_REF=""
ORIGINAL_DETACHED="false"

# Release branch created by this run
RELEASE_BRANCH=""
# "true" while the bump has uncommitted changes
BUMP_IN_PROGRESS="false"

# Prints <reason> to stderr and exits with <code>. The EXIT trap adds the PR
# URL and the manual steps left.
stop() {
  printf '%s\n' "$2" >&2
  exit "$1"
}

# Prints <message> to stderr and exits with the generic failure code.
fail() {
  stop 1 "$1"
}

# Runs gh with the given arguments, retrying a failed query up to 3 times.
# Prints the output of the successful run; fails when none succeeds.
gh_retry() {
  local output attempt

  for attempt in 1 2 3; do
    if output="$(gh "$@")"; then
      printf '%s\n' "$output"
      return 0
    fi
    [[ $attempt -eq 3 ]] || sleep "$POLL_INTERVAL"
  done

  return 1
}

# Prints the manual steps left to finish the release from RELEASE_STAGE.
print_manual_steps() {
  local tag="$VERSION" commit="<merge commit>"

  [[ -n "$RELEASE_STAGE" ]] || return 0
  [[ -z "${MERGE_COMMIT:-}" ]] || commit="$MERGE_COMMIT"

  if [[ -n "$PR_URL" ]]; then
    printf 'Pull request: %s\n' "$PR_URL"
  fi
  echo "Manual steps left:"

  case "$RELEASE_STAGE" in
    committed)
      echo "  - git push -u origin $RELEASE_BRANCH, and open a PR into main"
      echo "    (or start over: git branch -D $RELEASE_BRANCH)"
      ;;
  esac
  case "$RELEASE_STAGE" in
    pushed)
      [[ -n "$PR_URL" ]] || echo "  - open a PR from $RELEASE_BRANCH into main"
      ;;
  esac
  case "$RELEASE_STAGE" in
    committed | pushed)
      echo "  - wait for CI on the PR and squash merge it"
      echo "  - wait for CI on the merge commit in main"
      ;;
  esac
  case "$RELEASE_STAGE" in
    committed | pushed | merged)
      echo "  - git fetch origin && git tag $tag $commit"
      echo "  - git push origin refs/tags/$tag"
      ;;
  esac
  echo "  - gh release create $tag --verify-tag --title $tag --generate-notes --latest=false"
}

# Fails when the working tree has any change, untracked files included.
require_clean_tree() {
  local status

  status="$(git status --porcelain --untracked-files=normal)" ||
    fail "git status failed."

  if [[ -n "$status" ]]; then
    printf '%s\n' "$status" >&2
    fail "The working tree is not clean. Commit or remove the changes above first."
  fi
}

# Remembers the checkout of the user, restored on exit.
remember_checkout() {
  if ORIGINAL_REF="$(git symbolic-ref --quiet --short HEAD)"; then
    ORIGINAL_DETACHED="false"
  else
    ORIGINAL_REF="$(git rev-parse HEAD)" || fail "Could not read HEAD."
    ORIGINAL_DETACHED="true"
  fi
}

# Goes back to the checkout of the user. The tree was clean at the start, so
# the changes of an unfinished bump are discarded, with its empty branch.
restore_checkout() {
  [[ -n "$ORIGINAL_REF" ]] || return 0

  if [[ "$BUMP_IN_PROGRESS" == "true" ]]; then
    git reset --quiet --hard || true
  fi

  if [[ "$ORIGINAL_DETACHED" == "true" ]]; then
    git checkout --quiet --detach "$ORIGINAL_REF" ||
      echo "Could not check out $ORIGINAL_REF again." >&2
  else
    git checkout --quiet "$ORIGINAL_REF" ||
      echo "Could not check out $ORIGINAL_REF again." >&2
  fi

  if [[ -n "$RELEASE_BRANCH" && -z "$RELEASE_STAGE" ]]; then
    git branch --quiet -D "$RELEASE_BRANCH" 2>/dev/null || true
  fi
}

on_exit() {
  local status=$?

  trap - EXIT
  restore_checkout
  if [[ $status -ne 0 ]]; then
    print_manual_steps >&2
  fi
  exit "$status"
}

preflight() {
  command -v git >/dev/null 2>&1 || fail "git is required and was not found."
  command -v gh >/dev/null 2>&1 || fail "gh is required and was not found."

  cd "$ROOT" || fail "Could not enter $ROOT."

  gh auth status >/dev/null 2>&1 || fail "gh is not authenticated. Run: gh auth login"

  require_clean_tree
  remember_checkout
  trap on_exit EXIT

  git fetch --prune --tags origin || fail "git fetch from origin failed."
}
