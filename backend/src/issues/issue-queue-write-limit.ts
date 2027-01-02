import type { IssueEditRateLimiter } from './issue-edit-rate-limiter.js';
import { issueEditRateLimited } from './issue-http-errors.js';

/**
 * Counts one queue write in the user's issue edit window, whatever the size of the queue. It runs
 * before any lookup, and a refused call consumes nothing.
 * @param {IssueEditRateLimiter} limiter - The per-user issue edit window.
 * @param {number} userId - The session's user.
 * @returns {void}
 * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429) when the window is full.
 */
export function consumeQueueWrite(limiter: IssueEditRateLimiter, userId: number): void {
  const decision = limiter.consume(userId, 1);

  if (!decision.allowed) throw issueEditRateLimited(Math.ceil(decision.retryAfterMs / 1000));
}
