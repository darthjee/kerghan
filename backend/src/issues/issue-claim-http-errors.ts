import { ConflictException, HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCodes } from '../core/error-codes.js';

/**
 * 409 `ISSUE_NOT_CLAIMED`: a release or renewal of an issue without an unexpired claim.
 * @returns {ConflictException} The exception.
 */
export function issueNotClaimed(): ConflictException {
  return new ConflictException({ code: ErrorCodes.ISSUE_NOT_CLAIMED, message: 'This issue is not claimed' });
}

/**
 * 409 `ISSUE_CLAIM_MISMATCH`: the issue's claim is not the one named.
 * @returns {ConflictException} The exception.
 */
export function issueClaimMismatch(): ConflictException {
  return new ConflictException({ code: ErrorCodes.ISSUE_CLAIM_MISMATCH, message: 'This issue is claimed with another claim id' });
}

/**
 * 429 `ISSUE_NEXT_RATE_LIMITED`, with `Retry-After` and `error.retryAfterSeconds`.
 * @param {number} retryAfterSeconds - Seconds until the user's window resets.
 * @returns {HttpException} The exception.
 */
export function issueNextRateLimited(retryAfterSeconds: number): HttpException {
  return new HttpException(
    {
      code: ErrorCodes.ISSUE_NEXT_RATE_LIMITED,
      message: 'Too many next-issue requests; try again later',
      retryAfterSeconds,
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}
