#!/usr/bin/env bash
#
# Push, opening and polling of the release PR of scripts/release.sh. Meant to
# be SOURCED: it reads VERSION, RELEASE_BRANCH and the polling constants, and
# uses fail and stop (preflight.sh) and classify_checks (checks.sh).
#
# Sets RELEASE_STAGE, PR_URL, PR_HEAD and PR_MERGED, read by the other sourced
# scripts.
# shellcheck disable=SC2034

# Head commit seen green, empty when the PR was merged by someone else
PR_HEAD=""
# "true" when the PR is already merged
PR_MERGED="false"

push_release_branch() {
  git push --quiet -u origin "$RELEASE_BRANCH" ||
    fail "git push of $RELEASE_BRANCH failed."
  RELEASE_STAGE="pushed"
  echo "Pushed $RELEASE_BRANCH."
}

# Opens the PR of the release branch into main and sets PR_URL.
open_release_pr() {
  local output

  output="$(gh pr create --base main --head "$RELEASE_BRANCH" \
    --title "Release $VERSION" --body "Release $VERSION")" ||
    fail "Could not open the PR of $RELEASE_BRANCH."

  PR_URL="$(printf '%s\n' "$output" | tail -n 1)"
  [[ -n "$PR_URL" ]] || fail "gh did not print the URL of the new PR."

  printf 'Opened %s\n' "$PR_URL"
}

# Prints "<state><tab><mergeable><tab><mergeStateStatus><tab><head>" of the
# PR, then one "<name><tab><state>" line per check.
query_release_pr() {
  gh pr view "$PR_URL" \
    --json state,mergeable,mergeStateStatus,statusCheckRollup,headRefOid \
    --jq '([.state, .mergeable, .mergeStateStatus, .headRefOid] | @tsv),
      (.statusCheckRollup[]? |
        if .__typename == "StatusContext"
        then [.context, .state]
        else [.name, (if .status == "COMPLETED" then (.conclusion // "") else "PENDING" end)]
        end | @tsv)'
}

# Polls the PR at PR_URL until it is green (sets PR_HEAD) or already merged
# (sets PR_MERGED). Stops the script on anything that cannot become green.
poll_release_pr() {
  local output header checks state mergeable merge_state head
  local tab=$'\t' newline=$'\n'
  local deadline=$((SECONDS + POLL_TIMEOUT))
  local last="no successful gh query"

  PR_HEAD=""
  PR_MERGED="false"

  printf 'Waiting for the checks of %s\n' "$PR_URL"

  while true; do
    # A failed query is retried, and never read as green.
    if output="$(query_release_pr)" && [[ -n "$output" ]]; then
      header="${output%%"$newline"*}"
      checks=""
      if [[ "$output" == *"$newline"* ]]; then
        checks="${output#*"$newline"}"
      fi

      IFS="$tab" read -r state mergeable merge_state head <<<"$header"

      case "$state" in
        MERGED)
          PR_MERGED="true"
          echo "The PR is already merged."
          return 0
          ;;
        CLOSED) stop 5 "The PR was closed without being merged." ;;
      esac

      if [[ "$mergeable" == "CONFLICTING" || "$merge_state" == "DIRTY" ]]; then
        stop 4 "The PR has merge conflicts."
      fi

      classify_checks "$checks"

      if [[ "$CHECKS_RESULT" == "red" ]]; then
        stop 3 "Failing checks: $CHECKS_FAILED"
      fi

      if [[ "$CHECKS_RESULT" == "green" && "$mergeable" == "MERGEABLE" ]]; then
        case "$merge_state" in
          CLEAN | UNSTABLE | HAS_HOOKS)
            PR_HEAD="$head"
            echo "The PR is green."
            return 0
            ;;
          UNKNOWN) ;;
          *) stop 5 "The PR cannot be merged: mergeStateStatus is $merge_state." ;;
        esac
      fi

      last="mergeable $mergeable, mergeStateStatus $merge_state, pending: ${CHECKS_PENDING:-none}"
    fi

    if [[ $SECONDS -ge $deadline ]]; then
      stop 5 "Timed out waiting for the PR. Last seen: $last"
    fi
    sleep "$POLL_INTERVAL"
  done
}
