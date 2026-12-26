import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { escapeLike } from '../core/escape-like.js';
import { Issue, type IssueState } from './entities/issue.entity.js';
import { IssuesProject } from './entities/issues-project.entity.js';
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
 * user, so it is scoped by the join to `issues_projects` (`user_id`, `deleted_token = 0`): another
 * user's issues and a deleted project's issues never match.
 */
@Injectable()
export class IssueSearchStore {
  /**
   * @param {Repository<Issue>} issues - The default-connection issue repository.
   */
  constructor(@InjectRepository(Issue) private readonly issues: Repository<Issue>) {}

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
    const builder = this.issues.createQueryBuilder('issue')
      .innerJoin(
        IssuesProject,
        'project',
        'project.id = issue.project_id AND project.user_id = :userId AND project.deleted_token = 0',
        { userId },
      );

    if (input.search !== '') {
      builder.where("issue.title LIKE :search ESCAPE '\\\\'", { search: `%${escapeLike(input.search)}%` });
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
