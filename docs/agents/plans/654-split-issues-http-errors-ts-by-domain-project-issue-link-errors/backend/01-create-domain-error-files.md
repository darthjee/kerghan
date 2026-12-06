# Create the three domain error files

Create three files in `backend/src/issues/`. Move each declaration verbatim from `issues-http-errors.ts`, with its comment or JSDoc. Each file gets only the `@nestjs/common` imports it uses, plus `import { ErrorCodes } from '../core/error-codes.js';` when it uses error codes.

- **`project-http-errors.ts`**: `PROJECT_NOT_FOUND_MESSAGE`, `REPOSITORY_NOT_FOUND_MESSAGE` (with its two-line boundary comment), `projectNotFound`, `repositoryNotFound`, `projectsLimitReached`, `projectNameTaken`, `projectRepositoryTaken`, `projectRepositoryNotAdded`, `projectHasLinks`, `projectHasNoRepository`, `projectRepositoryUnavailable`, `projectRepositoryChanged`. Imports: `ConflictException` and `NotFoundException`.
- **`issue-http-errors.ts`**: `ISSUE_NOT_FOUND_MESSAGE`, `issueNotFound`, `issuesLimitReached`, `issueEditRateLimited`, `issueLinked`. Imports: `ConflictException`, `HttpException`, `HttpStatus` and `NotFoundException`.
- **`issue-link-http-errors.ts`**: the `AttachDifference` and `CredentialUnusableReason` types, `githubIssueNotFound`, `githubIssueAlreadyLinked`, `issueAlreadyLinked`, `issueAttachConfirmationRequired`, `issueNotLinked`, `issueUnlinkHasUnsentChanges`, `githubCredentialUnusable`, `githubIssueIsPullRequest`, `issueLinkRateLimited`, `issueLinkGone`. Imports: `ConflictException`, `HttpException`, `HttpStatus`, `NotFoundException` and `UnprocessableEntityException`.

Expected sizes are about 140, 60 and 150 lines, all under 200.

## Files to Change
- `backend/src/issues/project-http-errors.ts`: new.
- `backend/src/issues/issue-http-errors.ts`: new.
- `backend/src/issues/issue-link-http-errors.ts`: new.
