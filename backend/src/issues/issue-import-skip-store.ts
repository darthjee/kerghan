import { Injectable } from '@nestjs/common';
import { In, type EntityManager } from 'typeorm';
import { IssueImportSkip } from './entities/issue-import-skip.entity.js';

// Named SQL constants only (docs/agents/modules/issues/security.md#review-checklist, item 7).
const USER_PROJECT_IDS = 'SELECT id FROM issues_projects WHERE user_id = ?';

/**
 * The queries of `issues_import_skips`. Every write runs in the caller's transaction, after the
 * caller took the project row lock.
 */
@Injectable()
export class IssueImportSkipStore {
  /**
   * Records a GitHub issue as left out of the project's imports; a repeat changes nothing.
   * @param {EntityManager} manager - The unlink's transaction.
   * @param {number} projectId - The project's internal id.
   * @param {number} githubIssueId - GitHub's global issue id.
   * @returns {Promise<void>}
   */
  async record(manager: EntityManager, projectId: number, githubIssueId: number): Promise<void> {
    await manager.query(
      'INSERT INTO issues_import_skips (project_id, github_issue_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE id = id',
      [projectId, githubIssueId],
    );
  }

  /**
   * Forgets a record, when the issue is linked again by hand.
   * @param {EntityManager} manager - The linking transaction.
   * @param {number} projectId - The project's internal id.
   * @param {number} githubIssueId - GitHub's global issue id.
   * @returns {Promise<void>}
   */
  async remove(manager: EntityManager, projectId: number, githubIssueId: number): Promise<void> {
    await manager.query('DELETE FROM issues_import_skips WHERE project_id = ? AND github_issue_id = ?', [projectId, githubIssueId]);
  }

  /**
   * @param {EntityManager} manager - The manager to read through.
   * @param {number} projectId - The project's internal id.
   * @param {number[]} githubIssueIds - The candidates.
   * @returns {Promise<Set<number>>} Those recorded for the project.
   */
  async recordedAmong(manager: EntityManager, projectId: number, githubIssueIds: number[]): Promise<Set<number>> {
    if (githubIssueIds.length === 0) return new Set();

    const rows = await manager.getRepository(IssueImportSkip).findBy({ projectId, githubIssueId: In(githubIssueIds) });

    return new Set(rows.map((row) => row.githubIssueId));
  }

  /**
   * The project-delete cascade.
   * @param {EntityManager} manager - The deleting transaction's manager.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<void>}
   */
  async deleteForProject(manager: EntityManager, projectId: number): Promise<void> {
    await manager.query('DELETE FROM issues_import_skips WHERE project_id = ?', [projectId]);
  }

  /**
   * The `user.deleted` cascade; runs before the projects are deleted.
   * @param {EntityManager} manager - The cleanup transaction's manager.
   * @param {number} userId - The user.
   * @returns {Promise<void>}
   */
  async deleteForUser(manager: EntityManager, userId: number): Promise<void> {
    await manager.query(`DELETE FROM issues_import_skips WHERE project_id IN (${USER_PROJECT_IDS})`, [userId]);
  }
}
