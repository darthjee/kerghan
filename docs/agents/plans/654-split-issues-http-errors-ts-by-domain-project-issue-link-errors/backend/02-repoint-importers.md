# Repoint importers and delete the old file

Change every `from './issues-http-errors.js'` (and `from '../issues-http-errors.js'` in specs) to the new file or files that hold each imported name. Split a mixed import list into one import per file. Keep `import type` for the type-only imports. Then delete `issues-http-errors.ts`, and check with `grep -rn "issues-http-errors" backend/` that nothing references it (the spec is handled in step 03).

Known importers and their targets:
- `issues-access.ts` (`issueNotFound`, `projectNotFound`): issue + project
- `projects.service.ts`: project
- `project-creator.ts`: project
- `project-repository-changer.ts`: project
- `issues.service.ts` (`issueEditRateLimited`, `issueLinked`, `issuesLimitReached`): issue
- `issue-bulk-state.ts`: issue
- `github-values.ts`, `issue-sync-merge.ts` (`import type { AttachDifference }`): link
- `issue-link-writer.ts`: link + issue (`issuesLimitReached`) + project (`projectRepositoryChanged`)
- `issue-links.service.ts`: link + issue (`issuesLimitReached`) + project (`projectHasNoRepository`, `projectRepositoryUnavailable`)
- `issue-sync-triggers.service.ts`: link (`issueLinkGone`, `issueNotLinked`) + project (`projectHasNoRepository`, `projectRepositoryUnavailable`), plus any other names it imports
- `tests/issues-routes.access-matrix.e2e-spec.ts`: issue + project
- `tests/issue-links.controller.triggers.e2e-spec.ts`: link + project
- `tests/projects.controller.create.e2e-spec.ts`, `tests/projects.controller.manage.e2e-spec.ts`: project

## Files to Change
- `backend/src/issues/issues-access.ts`, `projects.service.ts`, `project-creator.ts`, `project-repository-changer.ts`, `issues.service.ts`, `issue-bulk-state.ts`, `github-values.ts`, `issue-sync-merge.ts`, `issue-link-writer.ts`, `issue-links.service.ts`, `issue-sync-triggers.service.ts`: change the import paths.
- `backend/src/issues/tests/issues-routes.access-matrix.e2e-spec.ts`, `issue-links.controller.triggers.e2e-spec.ts`, `projects.controller.create.e2e-spec.ts`, `projects.controller.manage.e2e-spec.ts`: change the import paths.
- `backend/src/issues/issues-http-errors.ts`: delete.
