import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { IssueSubIssue } from './entities/issue-sub-issue.entity.js';
import type { DependencySyncFailure } from './issue-dependency-sync-store.js';

/** One side of a relationship, as the sync needs it: its link and its project's repository. */
export interface LinkedSide {
  githubIssueId: number;
  githubNumber: number;
  status: string;
  repositoryId: number | null;
}

/**
 * The `issues_sub_issues` queries specific to the reconcile's push and pull
 * (`docs/agents/specs/next-workable-issue/sub-issues.md#github-sync`), kept apart from
 * `IssueSubIssueStore`'s CRUD/cascade queries.
 */
@Injectable()
export class IssueSubIssueSyncStore {
  /**
   * The link and repository of an issue of one of the user's live projects.
   * @param {EntityManager} manager - The manager to read through.
   * @param {number} userId - The project owner.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<LinkedSide | null>} The side, or `null` when the issue has no link.
   */
  async findSide(manager: EntityManager, userId: number, issueId: number): Promise<LinkedSide | null> {
    const rows: Array<{ github_issue_id: string | number; github_number: number; status: string; repository_id: number | null }> = await manager.query(
      'SELECT l.github_issue_id, l.github_number, l.status, p.repository_id FROM issues_github_links l '
      + 'JOIN issues i ON i.id = l.issue_id JOIN issues_projects p ON p.id = i.project_id '
      + 'WHERE l.issue_id = ? AND p.user_id = ? AND p.deleted_token = 0',
      [issueId, userId],
    );

    if (rows.length === 0) return null;

    return {
      githubIssueId: Number(rows[0].github_issue_id),
      githubNumber: rows[0].github_number,
      status: rows[0].status,
      repositoryId: rows[0].repository_id,
    };
  }

  /**
   * @param {EntityManager} manager - The manager to write through.
   * @param {number} id - The row's internal id.
   * @param {Date} syncedAt - When GitHub confirmed the relationship.
   * @returns {Promise<void>}
   */
  async markSynced(manager: EntityManager, id: number, syncedAt: Date): Promise<void> {
    await manager.getRepository(IssueSubIssue).update({ id }, { syncedAt, syncFailedReason: null });
  }

  /**
   * @param {EntityManager} manager - The manager to write through.
   * @param {number} id - The row's internal id.
   * @param {DependencySyncFailure} reason - Why the push failed.
   * @returns {Promise<void>}
   */
  async markSyncFailed(manager: EntityManager, id: number, reason: DependencySyncFailure): Promise<void> {
    await manager.getRepository(IssueSubIssue).update({ id }, { syncFailedReason: reason });
  }
}
