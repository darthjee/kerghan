# Refactor: Disable Codacy's base no-unused-vars rule, a false positive on TypeScript

## Context

Codacy reports 426 `UnusedCode` findings from the base ESLint rule `no-unused-vars` (pattern
`ESLint8_no-unused-vars`), all on `.ts` files under `backend/`. The base rule does not understand
TypeScript, so these are false positives. They are 426 of the 437 `UnusedCode` findings on `main`
(commit 252f7d8f).

| Kind | Findings | Example |
| --- | --- | --- |
| Constructor parameter properties, used through `this.x` or read by callers | 361 | `constructor(private readonly clock: Clock) {}` |
| Parameter names in type signatures, abstract methods and `.d.ts` files, plus enum members | 58 | `abstract launch(task: SyncTask): void;` |
| `_`-prefixed parameters | 7 | `deliver(_message: EmailMethodMessage)` |

By directory, most are in `backend/src/issues`, then `integrations`, `repositories` and `types`.

The repo's own ESLint (`backend/eslint.config.mjs`) already turns the base rule off for TypeScript
and uses `@typescript-eslint/no-unused-vars`.

## What needs to be done

- Codacy UI (manual step, by a repository admin): disable the ESLint `no-unused-vars` pattern in
  the repository's code patterns, keeping `@typescript-eslint/no-unused-vars` enabled. The pattern
  is also disabled for frontend JavaScript; there are no such findings there today, and the
  frontend's own ESLint still runs in CI.
- `.codacy.yml`: once the pattern is disabled, remove the six `backend/src/auth/events/*.event.ts`
  exclusions (and their comment) under `eslint`, `eslint-8` and `eslint-9`, added by #225. Keep
  the `logging.module.ts` exclusion, which covers a different rule.
- `.codacy.yml`: record the disabled pattern and the reason in a comment, so it is visible from
  the repo.
- Do not add more `exclude_paths` entries: that hides every ESLint finding in each file, and the
  list would have to grow with each new class.

## Acceptance criteria

- [ ] After re-analysis of `main`, there are no `ESLint8_no-unused-vars` findings.
- [ ] `@typescript-eslint/no-unused-vars` is still enabled in Codacy.
- [ ] The six `*.event.ts` exclusions are gone from `.codacy.yml`; `logging.module.ts` stays.
- [ ] `.codacy.yml` records the disabled pattern and the reason.
