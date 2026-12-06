# Issue: Split issues-http-errors.ts by domain (project / issue / link errors)

## Description

Split `backend/src/issues/issues-http-errors.ts` into three files, one per domain: project errors, issue errors and issue-link/GitHub errors. Every importer is updated, and the old file is deleted with no re-export left behind. This is a pure refactor with no behavior change.

Part of Epic #653 (reduce oversized backend files). Responsible agent: `backend`.

## Problem

`backend/src/issues/issues-http-errors.ts` has 300 lines, right at the backend ESLint `max-lines` limit (`warn`, 300). It is a flat list of about 25 exception factories, with their message constants and two types, covering projects, issues and GitHub links. Any new error added to the module pushes it over the limit.

## Expected Behavior

- Each new file is well below 300 lines (aim for 200 or less).
- No behavior change: every exception class, status code, message, error code and body is byte-identical.
- No test is removed. Specs that import from the old path are updated.
- Docs that name `issues-http-errors.ts` (for example `docs/agents/modules/issues*` or `docs/agents/backend/routes/issues/errors-and-validation.md`) are updated.
- Lint, unit, e2e and db specs pass, run through `docker-compose` (never on the host). Backend coverage does not drop.

## Solution

### File names and boundaries

Three flat files in `backend/src/issues/`, following the module's existing `*-http-errors.ts` pattern and the singular domain prefixes used elsewhere in the module (`project-store.ts`, `issue-store.ts`, `issue-link-store.ts`):

| New file | Contents |
|---|---|
| `project-http-errors.ts` | `PROJECT_NOT_FOUND_MESSAGE`, `REPOSITORY_NOT_FOUND_MESSAGE`, `projectNotFound`, `repositoryNotFound`, `projectsLimitReached`, `projectNameTaken`, `projectRepositoryTaken`, `projectRepositoryNotAdded`, `projectHasLinks`, `projectHasNoRepository`, `projectRepositoryUnavailable`, `projectRepositoryChanged` |
| `issue-http-errors.ts` | `ISSUE_NOT_FOUND_MESSAGE`, `issueNotFound`, `issuesLimitReached`, `issueEditRateLimited`, `issueLinked` |
| `issue-link-http-errors.ts` | `AttachDifference`, `CredentialUnusableReason`, `githubIssueNotFound`, `githubIssueAlreadyLinked`, `issueAlreadyLinked`, `issueAttachConfirmationRequired`, `issueNotLinked`, `issueUnlinkHasUnsentChanges`, `githubCredentialUnusable`, `githubIssueIsPullRequest`, `issueLinkRateLimited`, `issueLinkGone` |

The rule for placement is what the error is *about*, not who raises it:

- `projectHasNoRepository`, `projectRepositoryUnavailable` and `projectRepositoryChanged` are raised only by link code (`issue-links.service.ts`, `issue-sync-triggers.service.ts`, `issue-link-writer.ts`), but they describe the project's state and carry `PROJECT_*` codes, so they go in `project-http-errors.ts`.
- `issueLinked` (`ISSUE_LINKED`) is the refusal to delete a linked issue, raised by `issues.service.ts`, so it goes in `issue-http-errors.ts`. `issueAlreadyLinked` and `issueNotLinked` are refusals of link operations, so they go in `issue-link-http-errors.ts`.
- `repositoryNotFound` goes with project errors: project create and repository change raise it.

Each constant keeps its comment, and each factory keeps its JSDoc, moved verbatim. Expected sizes: about 140, 60 and 150 lines.

### Alternatives considered

- **Two files** (project+issue, link): rejected; the combined file would be over 200 lines.
- **An `issues/errors/` subfolder**: rejected; the module is flat, and the sibling modules keep their error helpers at the module root.
- **Keeping `issues-http-errors.ts` as a re-export barrel**: rejected (see Backward compatibility).

### Scope

In scope: moving the code, updating the importers, splitting the spec and updating the docs.

Out of scope:
- rewording any JSDoc or comment;
- changing `ErrorCodes`;
- merging `REPOSITORY_NOT_FOUND_MESSAGE` with the Repositories module's copy (the duplication is intentional, because of the module boundary);
- changing the other modules' error files.

### Backward compatibility

Every importer is inside `backend/src/issues/` (11 source files and 5 specs). Nothing outside the module imports this file; `repositories/` has its own `repositoryNotFound`. So no barrel is needed, and the old file is deleted. The HTTP responses do not change (byte-identical bodies, statuses and codes). This includes the single `404` message for a missing project, a foreign one or a deleted one, which keeps existence from leaking.

### Testing strategy

Split `tests/issues-http-errors.spec.ts` (190 lines) into `tests/project-http-errors.spec.ts`, `tests/issue-http-errors.spec.ts` and `tests/issue-link-http-errors.spec.ts`. This mirrors the one-spec-per-errors-file pattern the other modules follow. Every existing assertion moves over unchanged; none is dropped. The e2e specs that import from the old path only get their imports changed. Run lint, unit, e2e and db through `docker-compose`.

### Docs and the ESLint boundary

- `docs/agents/backend/routes/issues/errors-and-validation.md` (line 7): name the three new files instead of `issues/issues-http-errors.ts`.
- `docs/agents/modules/issues/required-tests.md` (line 55): replace `issues-http-errors.spec.ts` with the three new spec names.
- The ESLint module-boundary rules in `backend/eslint.config.*` restrict only the Issues module's imports from Integrations and Auth, so the split does not touch them. No config change is needed.

### Performance & security

Not applicable: this is a pure refactor with no runtime change. The security-relevant behaviour, the single `projectNotFound` / `issueNotFound` messages that never leak existence, is covered by the byte-identical acceptance criterion.

## Benefits

- Every errors file stays well under the `max-lines` limit, with room for new errors.
- Each file has one domain, so finding or adding an error is obvious.
- Each spec mirrors one errors file, matching the other modules' layout.
