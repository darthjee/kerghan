# Update the docs that name the old file

Replace the references to the old file and spec. Afterwards, `grep -rn "issues-http-errors" docs/ backend/` should return nothing outside `docs/agents/issues/` and `docs/agents/plans/`.

- `docs/agents/backend/routes/issues/errors-and-validation.md` line 7: "their helpers live in `issues/issues-http-errors.ts`" becomes "their helpers live in `issues/project-http-errors.ts`, `issues/issue-http-errors.ts` and `issues/issue-link-http-errors.ts` (one file per domain)". Keep the rest of the sentence.
- `docs/agents/modules/issues/required-tests.md` line 55: replace `issues-http-errors.spec.ts` with `project-http-errors.spec.ts`, `issue-http-errors.spec.ts`, `issue-link-http-errors.spec.ts`.

No ESLint config change is needed: the Issues boundary rules restrict only imports from Integrations and Auth.

## Files to Change
- `docs/agents/backend/routes/issues/errors-and-validation.md`: name the three new files.
- `docs/agents/modules/issues/required-tests.md`: name the three new specs.
