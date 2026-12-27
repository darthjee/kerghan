import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { IssueSubIssueSyncStore } from './issue-sub-issue-sync-store.js';
import type { GithubIssueRepo } from '../integrations/integrations-github.public.js';
import type { RepositorySummary } from '../repositories/repositories.public.js';
import { RepositoriesService } from '../repositories/repositories.service.js';

/** The parent's GitHub address, the target of both writes. */
export interface ParentTarget {
  repo: GithubIssueRepo;
  number: number;
}

/**
 * What a sub-issue/parent pair allows on GitHub: `unlinked` (a side has no link), `local` (a link is
 * `gone`, a repository is dangling or Unavailable, or the owners differ) or `syncable`.
 */
export type ParentPair =
  | { kind: 'unlinked' }
  | { kind: 'local' }
  | { kind: 'syncable'; parent: ParentTarget; parentGithubIssueId: number; childGithubIssueId: number };

/**
 * Reads whether a pair may be pushed to, or removed from, GitHub
 * (`docs/agents/specs/next-workable-issue/sub-issues.md#across-repositories-and-owners`).
 */
@Injectable()
export class IssueParentPairs {
  /**
   * @param {IssueSubIssueSyncStore} store - Each side's link and repository.
   * @param {RepositoriesService} repositories - The repositories' status and names.
   * @param {DataSource} dataSource - The default connection.
   */
  constructor(
    private readonly store: IssueSubIssueSyncStore,
    private readonly repositories: RepositoriesService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * @param {number} userId - The project owner.
   * @param {number} childIssueId - The sub-issue.
   * @param {number} parentIssueId - The parent.
   * @returns {Promise<ParentPair>} What the pair allows now.
   */
  async resolve(userId: number, childIssueId: number, parentIssueId: number): Promise<ParentPair> {
    const child = await this.store.findSide(this.dataSource.manager, userId, childIssueId);
    const parent = await this.store.findSide(this.dataSource.manager, userId, parentIssueId);

    if (child === null || parent === null) return { kind: 'unlinked' };
    if (child.status === 'gone' || parent.status === 'gone') return { kind: 'local' };
    if (child.repositoryId === null || parent.repositoryId === null) return { kind: 'local' };

    const summaries = await this.repositories.projectSummaries(userId, [child.repositoryId, parent.repositoryId]);
    const childRepo = usable(summaries.get(child.repositoryId));
    const parentRepo = usable(summaries.get(parent.repositoryId));

    if (childRepo === null || parentRepo === null || childRepo.owner.toLowerCase() !== parentRepo.owner.toLowerCase()) {
      return { kind: 'local' };
    }

    return {
      kind: 'syncable',
      parent: { repo: { githubId: parentRepo.githubId, owner: parentRepo.owner, name: parentRepo.name }, number: parent.githubNumber },
      parentGithubIssueId: parent.githubIssueId,
      childGithubIssueId: child.githubIssueId,
    };
  }
}

/**
 * @param {RepositorySummary | undefined} summary - A repository summary, if it resolves.
 * @returns {RepositorySummary | null} It, unless dangling or Unavailable.
 */
function usable(summary: RepositorySummary | undefined): RepositorySummary | null {
  return summary === undefined || summary.status === 'unavailable' ? null : summary;
}
