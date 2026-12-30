import { sampleIssue } from './fake-issues.service.js';
import type { IssueNextService } from '../../issue-next.service.js';
import type { NextIssueInput, NextIssueResponse } from '../../types/issues-api.types.js';

/** The `IssueNextService` method the controller uses. */
export type IssueNextServiceSurface = Pick<IssueNextService, 'next'>;

/**
 * A recording stand-in for `IssueNextService` in the HTTP-layer specs (the real one runs MySQL): it
 * answers a canned result, or throws the error set with `failWith`, and logs its call (`calls`).
 */
export class FakeIssueNextService implements IssueNextServiceSurface {
  readonly calls: Array<{ method: 'next'; userId: number; args: unknown[] }> = [];
  result: NextIssueResponse = { issue: sampleIssue(), claim: null, blockedCount: 0, claimedCount: 0 };
  #failure: Error | null = null;

  /** Makes the next call throw `error`. */
  failWith(_method: 'next', error: Error): this {
    this.#failure = error;

    return this;
  }

  async next(userId: number, input: NextIssueInput): Promise<NextIssueResponse> {
    this.calls.push({ method: 'next', userId, args: [input] });

    if (this.#failure !== null) {
      const error = this.#failure;

      this.#failure = null;
      throw error;
    }

    return this.result;
  }
}
