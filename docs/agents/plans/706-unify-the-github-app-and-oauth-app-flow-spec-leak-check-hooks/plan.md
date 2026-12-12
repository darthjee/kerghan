# Plan: Unify the GitHub App and OAuth App flow-spec leak-check hooks

Issue: [706-unify-the-github-app-and-oauth-app-flow-spec-leak-check-hooks.md](../../issues/706-unify-the-github-app-and-oauth-app-flow-spec-leak-check-hooks.md)

## Overview
A test-only change: extract the canary leak check that runs after each flow-service test into one shared helper, `expectNoCanaryLeak(h)`. Both `useGithubAppFlow` and `useOauthAppFlow` call it, so the OAuth App flow specs also check `secretHint` and state rows.

See [backend.md](backend.md) for the full plan.
