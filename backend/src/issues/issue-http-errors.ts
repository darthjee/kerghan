import { ConflictException, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { ErrorCodes } from '../core/error-codes.js';

// One message for a missing issue or one that belongs to another project.
export const ISSUE_NOT_FOUND_MESSAGE = 'Issue not found';

/**
 * 404 `NOT_FOUND`: the single answer for an issue that is missing or in another project.
 * @returns {NotFoundException} The exception.
 */
export function issueNotFound(): NotFoundException {
  return new NotFoundException(ISSUE_NOT_FOUND_MESSAGE);
}

/**
 * 409 `ISSUES_LIMIT_REACHED`: the project already holds the maximum number of issues.
 * @returns {ConflictException} The exception.
 */
export function issuesLimitReached(): ConflictException {
  return new ConflictException({
    code: ErrorCodes.ISSUES_LIMIT_REACHED,
    message: 'This project reached the maximum number of issues',
  });
}

/**
 * 429 `ISSUE_EDIT_RATE_LIMITED`, with `Retry-After` and `error.retryAfterSeconds`.
 * @param {number} retryAfterSeconds - Seconds until the user's edit window resets.
 * @returns {HttpException} The exception.
 */
export function issueEditRateLimited(retryAfterSeconds: number): HttpException {
  return new HttpException(
    {
      code: ErrorCodes.ISSUE_EDIT_RATE_LIMITED,
      message: 'Too many edits; try again later',
      retryAfterSeconds,
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

/**
 * 409 `ISSUE_LINKED`: a delete of an issue that still has a GitHub link.
 * @returns {ConflictException} The exception.
 */
export function issueLinked(): ConflictException {
  return new ConflictException({
    code: ErrorCodes.ISSUE_LINKED,
    message: 'Unlink this issue before deleting it',
  });
}
