# Plan: Refactor: Disable Codacy's base no-unused-vars rule, a false positive on TypeScript

Issue: [786_refactor-disable-codacy-s-base-no-unused-vars-rule](../../issues/786-refactor-disable-codacy-s-base-no-unused-vars-rule-a-false-positive-on-typescript.md)

## Overview
Drop the now-redundant ESLint exclusions from `.codacy.yml` and record that the base
`no-unused-vars` pattern is disabled in the Codacy UI.

## Context
The pattern itself can only be disabled in the Codacy UI by a repository admin. The `.codacy.yml`
change describes that state, so it must not be merged before the manual step is done. The file is
root-level configuration, owned by the architect (no specialist has work).

## Implementation Steps

### Step 1 — Manual: disable the pattern (repository admin)
In Codacy, repository Code patterns, ESLint: disable `no-unused-vars`
(`ESLint8_no-unused-vars`); keep `@typescript-eslint/no-unused-vars` enabled.

### Step 2 — Update `.codacy.yml`
Remove the six `*.event.ts` exclusions and their comment from `eslint`, `eslint-8` and
`eslint-9`; keep `logging.module.ts`; add a comment recording the disabled pattern and why.

## Files to Change
- `.codacy.yml` — as in Step 2.

## Notes
- At planning time Codacy still reported 426 `ESLint8_no-unused-vars` findings, so Step 1 had not
  been done.
- No CI job covers `.codacy.yml`; verify it parses as YAML.
