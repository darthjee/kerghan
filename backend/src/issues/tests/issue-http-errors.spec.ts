import { ErrorCodes } from '../../core/error-codes.js';
import { issueEditRateLimited, issueLinked, issueNotFound, issuesLimitReached } from '../issue-http-errors.js';

describe('issue-http-errors', () => {
  it.each([
    ['issueNotFound', issueNotFound(), 'Issue not found'],
  ])('%s is a plain 404 with the category message', (_name, error, message) => {
    expect(error.getStatus()).toBe(404);
    expect(error.getResponse()).toEqual(expect.objectContaining({ message }));
  });

  it.each([
    ['issuesLimitReached', issuesLimitReached(), ErrorCodes.ISSUES_LIMIT_REACHED, 'This project reached the maximum number of issues'],
    ['issueLinked', issueLinked(), ErrorCodes.ISSUE_LINKED, 'Unlink this issue before deleting it'],
  ])('%s is a 409 with its code and message and no meta', (_name, error, code, message) => {
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toEqual({ code, message });
  });

  it('issueEditRateLimited is a 429 carrying retryAfterSeconds', () => {
    const error = issueEditRateLimited(42);

    expect(error.getStatus()).toBe(429);
    expect(error.getResponse()).toEqual({
      code: ErrorCodes.ISSUE_EDIT_RATE_LIMITED,
      message: 'Too many edits; try again later',
      retryAfterSeconds: 42,
    });
  });
});
