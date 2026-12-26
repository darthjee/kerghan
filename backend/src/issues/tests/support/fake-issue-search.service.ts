import type { IssueSearchService } from '../../issue-search.service.js';
import type { IssueSearchResponse, SearchIssuesInput } from '../../types/issues-api.types.js';

/** The `IssueSearchService` methods the controller uses. */
export type IssueSearchServiceSurface = Pick<IssueSearchService, 'search'>;

/** One logged call. */
export interface FakeIssueSearchCall {
  method: keyof IssueSearchServiceSurface;
  userId: number;
  args: unknown[];
}

/** A one-match search body, for responses. */
export function sampleSearchResponse(): IssueSearchResponse {
  return {
    issues: [{
      id: '3f2a0000-0000-4000-8000-0000000000e3',
      title: 'Found issue',
      state: 'open',
      projectId: '3f2a0000-0000-4000-8000-0000000000c9',
      projectName: 'Roadmap',
    }],
    pagination: { page: 1, perPage: 50, total: 1, totalPages: 1 },
  };
}

/**
 * A recording stand-in for `IssueSearchService` in the HTTP-layer specs (the real one runs
 * MySQL): it answers a canned result, or throws the error set with `failWith`, and logs its call
 * (`calls`), so a spec sees exactly what the controller validated and passed on.
 */
export class FakeIssueSearchService implements IssueSearchServiceSurface {
  readonly calls: FakeIssueSearchCall[] = [];
  response: IssueSearchResponse = sampleSearchResponse();
  #failure: Error | null = null;

  /** Makes the next call throw `error`. */
  failWith(_method: keyof IssueSearchServiceSurface, error: Error): this {
    this.#failure = error;

    return this;
  }

  async search(userId: number, input: SearchIssuesInput): Promise<IssueSearchResponse> {
    this.calls.push({ method: 'search', userId, args: [input] });

    if (this.#failure) {
      const error = this.#failure;

      this.#failure = null;
      throw error;
    }

    return this.response;
  }
}
