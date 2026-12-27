#!/usr/bin/env bash
#
# Confirmation and squash merge of the release PR of scripts/release.sh. Meant
# to be SOURCED: it reads VERSION, ASSUME_YES, PR_URL, PR_HEAD and the polling
# constants, and uses fail and stop (preflight.sh).
#
# Sets MERGE_COMMIT and RELEASE_STAGE, read by the other sourced scripts.
# shellcheck disable=SC2034

# Commit of the merged PR on main, the one to tag
MERGE_COMMIT=""

# Returns when the merge is confirmed, or with --yes. Otherwise stops.
confirm_merge() {
  local answer=""

  if [[ "$ASSUME_YES" == "true" ]]; then
    return 0
  fi

  printf 'Squash merge %s (release %s) into main? [y/N] ' "$PR_URL" "$VERSION"

  if ! read -r answer; then
    echo
    fail "No input to read a confirmation from: not merged."
  fi

  case "$answer" in
    y | yes) return 0 ;;
    *) fail "Not confirmed: not merged." ;;
  esac
}

# Squash merges the PR, only if its head is still PR_HEAD.
merge_release_pr() {
  gh pr merge "$PR_URL" --squash --match-head-commit "$PR_HEAD" ||
    stop 5 "The merge was refused or failed (see the gh output above)."

  echo "Merged the PR."
}

# Sets MERGE_COMMIT from the merged PR, retrying while it is not known.
read_merge_commit() {
  local sha
  local deadline=$((SECONDS + POLL_TIMEOUT))

  # The PR is merged by now, whoever did it.
  RELEASE_STAGE="merged"

  while true; do
    if sha="$(gh pr view "$PR_URL" --json mergeCommit --jq '.mergeCommit.oid // ""')" &&
      [[ -n "$sha" ]]; then
      MERGE_COMMIT="$sha"
      return 0
    fi

    if [[ $SECONDS -ge $deadline ]]; then
      stop 5 "Timed out waiting for the merge commit of the PR."
    fi
    sleep "$POLL_INTERVAL"
  done
}
