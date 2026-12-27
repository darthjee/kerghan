#!/usr/bin/env bash
#
# CI check classification of scripts/release.sh. Meant to be SOURCED. Pure: it
# makes no gh call, so it can be fed sample lines.
#
# The CHECKS_* globals are read by the other sourced scripts.
# shellcheck disable=SC2034

# Check run of the CircleCI workflow that must have succeeded
REQUIRED_CHECK="test"

# "red", "green" or "pending", set by classify_checks
CHECKS_RESULT=""
# Names of the failing and of the pending checks, comma separated
CHECKS_FAILED=""
CHECKS_PENDING=""

# Classifies <lines>, one "<name><tab><state>" per check run or commit status,
# into the CHECKS_* globals. Green needs REQUIRED_CHECK to have succeeded and
# every other line to be SUCCESS, NEUTRAL or SKIPPED. An unknown or empty state
# is a failure.
classify_checks() {
  local name state required_passed="false"
  local tab=$'\t'

  CHECKS_RESULT=""
  CHECKS_FAILED=""
  CHECKS_PENDING=""

  while IFS="$tab" read -r name state; do
    [[ -n "$name" ]] || continue

    case "$state" in
      SUCCESS)
        if [[ "$name" == "$REQUIRED_CHECK" ]]; then
          required_passed="true"
        fi
        ;;
      NEUTRAL | SKIPPED) ;;
      PENDING | EXPECTED) CHECKS_PENDING="${CHECKS_PENDING:+$CHECKS_PENDING, }$name" ;;
      *) CHECKS_FAILED="${CHECKS_FAILED:+$CHECKS_FAILED, }$name" ;;
    esac
  done <<<"$1"

  if [[ -n "$CHECKS_FAILED" ]]; then
    CHECKS_RESULT="red"
  elif [[ -n "$CHECKS_PENDING" ]]; then
    CHECKS_RESULT="pending"
  elif [[ "$required_passed" == "true" ]]; then
    CHECKS_RESULT="green"
  else
    CHECKS_RESULT="pending"
    CHECKS_PENDING="a successful $REQUIRED_CHECK check run"
  fi
}
