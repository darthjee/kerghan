import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { ErrorCodes } from '../core/error-codes.js';

/**
 * 422 `ISSUE_SELF_DEPENDENCY`: `add` with `blockingIssueId` resolving to the same issue as `:issueId`.
 * @returns {UnprocessableEntityException} The exception.
 */
export function issueSelfDependency(): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: ErrorCodes.ISSUE_SELF_DEPENDENCY,
    message: 'An issue cannot be blocked by itself',
  });
}

/**
 * 409 `ISSUE_DEPENDENCY_ALREADY_EXISTS`: `add` on a pair that is already a row.
 * @param {string} issueUuid - The blocked issue's public id, exposed as `meta.issueId`.
 * @param {string} blockingIssueUuid - The blocking issue's public id, exposed as `meta.blockingIssueId`.
 * @returns {ConflictException} The exception.
 */
export function issueDependencyAlreadyExists(issueUuid: string, blockingIssueUuid: string): ConflictException {
  return new ConflictException({
    code: ErrorCodes.ISSUE_DEPENDENCY_ALREADY_EXISTS,
    message: 'This dependency already exists',
    meta: { issueId: issueUuid, blockingIssueId: blockingIssueUuid },
  });
}

/**
 * 409 `ISSUE_DEPENDENCY_NOT_FOUND`: `remove` on a pair that is not a row (both issues resolve, so
 * `404` would be wrong).
 * @returns {ConflictException} The exception.
 */
export function issueDependencyNotFound(): ConflictException {
  return new ConflictException({
    code: ErrorCodes.ISSUE_DEPENDENCY_NOT_FOUND,
    message: 'This dependency does not exist',
  });
}
