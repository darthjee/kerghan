import { Injectable } from '@nestjs/common';
import { type IssueSearchRecord, IssueSearchStore } from './issue-search-store.js';
import type { IssueSearchResponse, IssueSearchResult, SearchIssuesInput } from './types/issues-api.types.js';

/**
 * The cross-project title search of the caller's issues (the dependency picker's read). Makes no
 * write and enqueues nothing.
 */
@Injectable()
export class IssueSearchService {
  /**
   * @param {IssueSearchStore} store - The joined, paginated read.
   */
  constructor(private readonly store: IssueSearchStore) {}

  /**
   * One page of the caller's issues whose title matches, across every live project.
   * @param {number} userId - The session's user.
   * @param {SearchIssuesInput} input - The validated page, page size and search.
   * @returns {Promise<IssueSearchResponse>} `{ issues, pagination }`; empty when nothing matches.
   */
  async search(userId: number, input: SearchIssuesInput): Promise<IssueSearchResponse> {
    const { rows, total } = await this.store.page(userId, input);

    return {
      issues: rows.map(toResult),
      pagination: {
        page: input.page,
        perPage: input.perPage,
        total,
        totalPages: Math.ceil(total / input.perPage),
      },
    };
  }
}

/**
 * The wire shape of one match; every field is copied explicitly, public ids only.
 * @param {IssueSearchRecord} row - The raw row.
 * @returns {IssueSearchResult} The match.
 */
function toResult(row: IssueSearchRecord): IssueSearchResult {
  return {
    id: row.uuid,
    title: row.title,
    state: row.state,
    projectId: row.projectUuid,
    projectName: row.projectName,
  };
}
