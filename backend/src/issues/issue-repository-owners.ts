import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RepositoriesService } from '../repositories/repositories.service.js';

/** The repository behind one issue's project. */
export interface IssueRepository {
  /** The owner's name, lower-cased (owners compare case-insensitively). */
  owner: string;
  unavailable: boolean;
}

/**
 * Which repository owner is behind each issue: GitHub allows sub-issues only across repositories of
 * the same owner (`docs/agents/specs/next-workable-issue/sub-issues.md#across-repositories-and-owners`).
 * The names are read through the Repositories service, never joined.
 */
@Injectable()
export class IssueRepositoryOwners {
  /**
   * @param {DataSource} dataSource - The default connection.
   * @param {RepositoriesService} repositories - The repository summaries.
   */
  constructor(
    private readonly dataSource: DataSource,
    private readonly repositories: RepositoriesService,
  ) {}

  /**
   * @param {number} userId - The projects' owner.
   * @param {number[]} issueIds - The issues' internal ids.
   * @returns {Promise<Map<number, IssueRepository>>} The repository by issue id; an issue whose
   *   project has none, or a dangling one, has no entry.
   */
  async forIssues(userId: number, issueIds: number[]): Promise<Map<number, IssueRepository>> {
    if (issueIds.length === 0) return new Map();

    const rows: Array<{ id: number; repository_id: number | null }> = await this.dataSource.manager.query(
      'SELECT i.id, p.repository_id FROM issues i JOIN issues_projects p ON p.id = i.project_id WHERE i.id IN (?) AND p.user_id = ?',
      [issueIds, userId],
    );
    const repositoryIds = rows.flatMap((row) => (row.repository_id === null ? [] : [row.repository_id]));

    if (repositoryIds.length === 0) return new Map();

    const summaries = await this.repositories.projectSummaries(userId, repositoryIds);
    const found = new Map<number, IssueRepository>();

    for (const row of rows) {
      const summary = row.repository_id === null ? undefined : summaries.get(row.repository_id);

      if (summary) found.set(row.id, { owner: summary.owner.toLowerCase(), unavailable: summary.status === 'unavailable' });
    }

    return found;
  }
}

/**
 * @param {IssueRepository | undefined} first - One side's repository.
 * @param {IssueRepository | undefined} second - The other side's.
 * @returns {boolean} Whether both are known and their owners differ.
 */
export function isCrossOwner(first: IssueRepository | undefined, second: IssueRepository | undefined): boolean {
  return first !== undefined && second !== undefined && first.owner !== second.owner;
}
