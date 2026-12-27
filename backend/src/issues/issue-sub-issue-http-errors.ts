import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { ErrorCodes } from '../core/error-codes.js';

/**
 * 422 `ISSUE_SELF_PARENT`: `set` with `parentIssueId` resolving to the same issue as `:issueId`.
 * @returns {UnprocessableEntityException} The exception.
 */
export function issueSelfParent(): UnprocessableEntityException {
  return new UnprocessableEntityException({ code: ErrorCodes.ISSUE_SELF_PARENT, message: 'An issue cannot be its own parent' });
}

/**
 * 409 `ISSUE_PARENT_ALREADY_SET`: `set` on an issue that has a parent (changing it is remove then set).
 * @returns {ConflictException} The exception.
 */
export function issueParentAlreadySet(): ConflictException {
  return new ConflictException({ code: ErrorCodes.ISSUE_PARENT_ALREADY_SET, message: 'This issue already has a parent' });
}

/**
 * 422 `ISSUE_PARENT_CYCLE`: the parent is a sub-issue, direct or indirect, of the issue.
 * @returns {UnprocessableEntityException} The exception.
 */
export function issueParentCycle(): UnprocessableEntityException {
  return new UnprocessableEntityException({ code: ErrorCodes.ISSUE_PARENT_CYCLE, message: 'This parent would create a cycle' });
}

/**
 * 409 `ISSUE_PARENT_DEPTH_EXCEEDED`: an issue of the attached subtree would have too many ancestors.
 * @returns {ConflictException} The exception.
 */
export function issueParentDepthExceeded(): ConflictException {
  return new ConflictException({ code: ErrorCodes.ISSUE_PARENT_DEPTH_EXCEEDED, message: 'Too many nested levels of sub-issues' });
}

/**
 * 409 `ISSUE_SUB_ISSUES_LIMIT_REACHED`: the parent is full.
 * @returns {ConflictException} The exception.
 */
export function issueSubIssuesLimitReached(): ConflictException {
  return new ConflictException({ code: ErrorCodes.ISSUE_SUB_ISSUES_LIMIT_REACHED, message: 'This parent has too many sub-issues' });
}

/**
 * 409 `ISSUE_PARENT_NOT_SET`: `remove` on an issue without a parent.
 * @returns {ConflictException} The exception.
 */
export function issueParentNotSet(): ConflictException {
  return new ConflictException({ code: ErrorCodes.ISSUE_PARENT_NOT_SET, message: 'This issue has no parent' });
}
