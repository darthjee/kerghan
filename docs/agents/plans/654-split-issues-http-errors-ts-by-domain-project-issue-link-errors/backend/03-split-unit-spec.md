# Split the unit spec

Split `backend/src/issues/tests/issues-http-errors.spec.ts` into three specs, one per new file, with each `describe` named after its file. Move every assertion unchanged. Where an `it.each` table mixes domains, split it into one table per spec with the same title and the same body:

- The plain-404 table (`projectNotFound`, `issueNotFound`, `repositoryNotFound`): the project rows go to the project spec and `issueNotFound` goes to the issue spec.
- The 409 "no meta" table: `projectHasNoRepository`, `projectRepositoryUnavailable` and `projectRepositoryChanged` go to the project spec, and `issueAlreadyLinked`, `issueNotLinked` and `issueUnlinkHasUnsentChanges` go to the link spec.
- "answers the repository 404 byte for byte like Add" (it imports `repositoryNotFound as addRepositoryNotFound` from `repositories-http-errors.js`) goes to the project spec.
- The `projectsLimitReached`/`projectNameTaken`/`projectRepositoryNotAdded` table, `projectRepositoryTaken` and `projectHasLinks` go to the project spec.
- The `issuesLimitReached`/`issueLinked` table and `issueEditRateLimited` go to the issue spec.
- `githubIssueNotFound`, `githubIssueAlreadyLinked`, `issueAttachConfirmationRequired`, `githubCredentialUnusable`, `githubIssueIsPullRequest`, `issueLinkRateLimited` and `issueLinkGone` go to the link spec.

Then delete the old spec. The total number of test cases must not drop, so compare the Jest test counts before and after. Backend coverage must not drop.

## Files to Change
- `backend/src/issues/tests/project-http-errors.spec.ts`: new.
- `backend/src/issues/tests/issue-http-errors.spec.ts`: new.
- `backend/src/issues/tests/issue-link-http-errors.spec.ts`: new.
- `backend/src/issues/tests/issues-http-errors.spec.ts`: delete.
