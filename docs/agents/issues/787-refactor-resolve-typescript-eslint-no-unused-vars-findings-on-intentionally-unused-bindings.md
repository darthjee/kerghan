# Refactor: Resolve @typescript-eslint/no-unused-vars findings on intentionally unused bindings

## Context

Codacy reports 7 `UnusedCode` findings from `@typescript-eslint/no-unused-vars`, all
intentional. Codacy does not apply the repo's `argsIgnorePattern: '^_'`.

Source: Codacy static analysis of `main` (commit 252f7d8f).

## What needs to be done

The preferred fix is to set the rule's `argsIgnorePattern` to `^_` in the Codacy code patterns,
matching `backend/eslint.config.mjs`. That is a Codacy UI setting and cannot be changed from the
repository; if Codacy does not allow the parameter, remove the unused bindings where the types
still check.

- Backend, `_raw`: `parseCredential` in
  `backend/src/integrations/types/github-app/github-app.strategy.ts` and
  `backend/src/integrations/types/oauth-app/oauth-app.strategy.ts`.
- Backend, `_secret`: `validate` and `onDelete` in `github-app.strategy.ts`, and `onDelete` in
  `backend/src/integrations/types/pat/pat.strategy.ts`.
- Backend, `_linkIds`: `afterCommit` in `backend/src/issues/issue-sync-trigger.ts`.
- Frontend, `node`: `BodyInput` in
  `frontend/assets/js/components/resources/issues/body/IssueBodyMarkdown.jsx`, destructured only
  to keep it off the DOM element. Change the code so no unused binding is left (for example, copy
  `props` and delete `node`) and drop the `eslint-disable` comment, which names the base rule and
  so does not cover this finding.

## Acceptance criteria

- [ ] The 7 bindings are no longer declared unused, or Codacy is configured to ignore them.
- [ ] `@typescript-eslint/no-unused-vars` stays enabled.
- [ ] Backend and frontend tests and lint pass.
- [ ] After re-analysis of `main`, the 7 findings are gone (verifiable only after merge).
