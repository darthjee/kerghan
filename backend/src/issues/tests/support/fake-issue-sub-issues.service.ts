import { sampleIssue } from './fake-issues.service.js';
import type { IssueSubIssuesService } from '../../issue-sub-issues.service.js';
import type { ParentSetInput, ParentWriteResponse, SubIssuesResponse } from '../../types/issues-api.types.js';

/** The `IssueSubIssuesService` methods the controller uses. */
export type IssueSubIssuesServiceSurface = Pick<IssueSubIssuesService, 'list' | 'set' | 'remove'>;

/** One logged call. */
export interface FakeIssueSubIssuesCall {
  method: keyof IssueSubIssuesServiceSurface;
  userId: number;
  args: unknown[];
}

/**
 * A recording stand-in for `IssueSubIssuesService` in the HTTP-layer specs (the real one runs
 * MySQL): every method answers a canned result, or throws the error set with `failWith`, and logs
 * its call (`calls`).
 */
export class FakeIssueSubIssuesService implements IssueSubIssuesServiceSurface {
  readonly calls: FakeIssueSubIssuesCall[] = [];
  subIssues: SubIssuesResponse = {
    subIssues: [{
      id: '3f2a0000-0000-4000-8000-0000000000e3',
      title: 'Sub-issue',
      state: 'open',
      projectId: '3f2a0000-0000-4000-8000-0000000000c9',
      syncState: 'local',
      syncFailedReason: null,
    }],
  };
  write: ParentWriteResponse = { issue: sampleIssue() };
  #failure: { method: keyof IssueSubIssuesServiceSurface; error: Error } | null = null;

  /** Makes the next call of `method` throw `error`. */
  failWith(method: keyof IssueSubIssuesServiceSurface, error: Error): this {
    this.#failure = { method, error };

    return this;
  }

  async list(userId: number, projectUuid: string, issueUuid: string): Promise<SubIssuesResponse> {
    this.#record('list', userId, projectUuid, issueUuid);

    return this.subIssues;
  }

  async set(userId: number, projectUuid: string, issueUuid: string, input: ParentSetInput): Promise<ParentWriteResponse> {
    this.#record('set', userId, projectUuid, issueUuid, input);

    return this.write;
  }

  async remove(userId: number, projectUuid: string, issueUuid: string): Promise<ParentWriteResponse> {
    this.#record('remove', userId, projectUuid, issueUuid);

    return this.write;
  }

  #record(method: keyof IssueSubIssuesServiceSurface, userId: number, ...args: unknown[]): void {
    this.calls.push({ method, userId, args });

    if (this.#failure?.method === method) {
      const { error } = this.#failure;

      this.#failure = null;
      throw error;
    }
  }
}
