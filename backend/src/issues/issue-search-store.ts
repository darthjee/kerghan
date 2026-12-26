import { Injectable } from '@nestjs/common';
import { escapeLike } from '../core/escape-like.js';
import type { IssueState } from './entities/issue.entity.js';
import { IssuesAccess } from './issues-access.js';
import type { SearchIssuesInput } from './types/issues-api.types.js';

/** One raw row of the cross-project search: public values only. */
export interface IssueSearchRecord {
  uuid: string;
  title: string;
  state: IssueState;
  projectUuid: string;
  projectName: string;
}

/**
 * The read of the cross-project title search. Unlike `IssueStore`, it spans every project of one
 * user; the scope is `IssuesAccess.ownIssuesQuery`, so another user's issues and a deleted
 * project's issues never match. Only the search, order, paging and selected columns are added here.
 */
@Injectable()
export class IssueSearchStore {
  /**
   * @param {IssuesAccess} access - The single access check, which scopes the read to the user.
   */
  constructor(private readonly access: IssuesAccess) {}

  /**
   * One page of the user's issues across their live projects, newest first
   * (`created_at DESC, id DESC`), and the total matching the search. The search is a literal,
   * case-insensitive substring of the title: `%`, `_` and `\` are escaped. The `body` column is
   * never selected. A page past the end is empty.
   * @param {number} userId - The owner.
   * @param {SearchIssuesInput} input - Page, page size and search.
   * @returns {Promise<{ rows: IssueSearchRecord[], total: number }>} The page and the total.
   */
  async page(userId: number, input: SearchIssuesInput): Promise<{ rows: IssueSearchRecord[]; total: number }> {
    const builder = this.access.ownIssuesQuery(userId);

    if (input.search !== '') {
      builder.andWhere("issue.title LIKE :search ESCAPE '\\\\'", { search: `%${escapeLike(input.search)}%` });
    }

    const total = await builder.getCount();
    const rows = await builder
      .select('issue.uuid', 'uuid')
      .addSelect('issue.title', 'title')
      .addSelect('issue.state', 'state')
      .addSelect('project.uuid', 'projectUuid')
      .addSelect('project.name', 'projectName')
      .orderBy('issue.created_at', 'DESC')
      .addOrderBy('issue.id', 'DESC')
      .offset((input.page - 1) * input.perPage)
      .limit(input.perPage)
      .getRawMany<IssueSearchRecord>();

    return { rows, total };
  }
}
