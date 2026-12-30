import { Injectable } from '@nestjs/common';
import { In, type EntityManager } from 'typeorm';
import { IssueSubIssue } from './entities/issue-sub-issue.entity.js';

// Named SQL constants only (docs/agents/modules/issues/security.md#review-checklist, item 7):
// a template literal that reads as SQL may interpolate nothing but one of these.
const PROJECT_ISSUE_IDS = 'SELECT id FROM issues WHERE project_id = ?';
const USER_PROJECT_IDS = 'SELECT id FROM issues_projects WHERE user_id = ?';
const USER_ISSUE_IDS = `SELECT id FROM issues WHERE project_id IN (${USER_PROJECT_IDS})`;

/** The values of a new relationship. */
export interface NewSubIssue {
  parentIssueId: number;
  childIssueId: number;
  createdAt: Date;
  /** Set only for a relationship read from GitHub (the pull). */
  syncedAt?: Date | null;
}

/** The two sides of a relationship. */
export interface SubIssuePair {
  parentIssueId: number;
  childIssueId: number;
}

/**
 * The queries of `issues_sub_issues` shared by the routes, the sync and every module cascade
 * (issue delete, project delete, `user.deleted`, unlink). Every write runs in the caller's
 * transaction, after the caller took the earlier locks of the module's order (projects, issues,
 * dependencies). "Which are the sub-issues of X" is the reverse query, never a second table.
 */
@Injectable()
export class IssueSubIssueStore {
  /**
   * The row naming the issue's parent, or `null`.
   * @param {EntityManager} manager - The manager to read through.
   * @param {number} childIssueId - The sub-issue's internal id.
   * @param {{ lock: boolean }} options - `lock` takes `FOR UPDATE` on the row.
   * @returns {Promise<IssueSubIssue | null>} The row, or `null`.
   */
  findByChild(manager: EntityManager, childIssueId: number, options: { lock: boolean } = { lock: false }): Promise<IssueSubIssue | null> {
    return manager.getRepository(IssueSubIssue).findOne({
      where: { childIssueId },
      ...(options.lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
  }

  /**
   * Inserts a relationship. A second parent surfaces as the driver's duplicate-entry error.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {NewSubIssue} values - The row's values.
   * @returns {Promise<IssueSubIssue>} The saved row.
   */
  insert(manager: EntityManager, values: NewSubIssue): Promise<IssueSubIssue> {
    const repository = manager.getRepository(IssueSubIssue);

    return repository.save(repository.create({
      parentIssueId: values.parentIssueId,
      childIssueId: values.childIssueId,
      createdAt: values.createdAt,
      syncedAt: values.syncedAt ?? null,
      syncFailedReason: null,
    }));
  }

  /**
   * Deletes the relationship naming the issue's parent.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} childIssueId - The sub-issue's internal id.
   * @returns {Promise<void>}
   */
  async deleteByChild(manager: EntityManager, childIssueId: number): Promise<void> {
    await manager.getRepository(IssueSubIssue).delete({ childIssueId });
  }

  /**
   * How many direct sub-issues an issue has.
   * @param {EntityManager} manager - The manager to read through.
   * @param {number} parentIssueId - The parent's internal id.
   * @returns {Promise<number>} The count.
   */
  countChildren(manager: EntityManager, parentIssueId: number): Promise<number> {
    return manager.getRepository(IssueSubIssue).count({ where: { parentIssueId } });
  }

  /**
   * The parent, grandparent and so on of an issue, nearest first. It stops at a repeated issue, so
   * it always ends.
   * @param {EntityManager} manager - The manager to read through.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<number[]>} The ancestors' internal ids.
   */
  async ancestorIds(manager: EntityManager, issueId: number): Promise<number[]> {
    const seen = new Set<number>([issueId]);
    const found: number[] = [];
    let row = await this.findByChild(manager, issueId);

    while (row !== null && !seen.has(row.parentIssueId)) {
      seen.add(row.parentIssueId);
      found.push(row.parentIssueId);
      row = await this.findByChild(manager, row.parentIssueId);
    }

    return found;
  }

  /**
   * Every sub-issue below an issue, at any level, read level by level. It never repeats an issue
   * and never includes the given one, so it always ends.
   * @param {EntityManager} manager - The manager to read through.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<number[]>} The descendants' internal ids.
   */
  async descendantIds(manager: EntityManager, issueId: number): Promise<number[]> {
    return (await this.#levelsBelow(manager, issueId)).flat();
  }

  /**
   * How many levels of sub-issues hang below an issue (`0` without any), read level by level.
   * @param {EntityManager} manager - The manager to read through.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<number>} The height of its subtree.
   */
  async subtreeHeight(manager: EntityManager, issueId: number): Promise<number> {
    return (await this.#levelsBelow(manager, issueId)).length;
  }

  /**
   * The unsynced, unfailed relationships of an issue (either side) whose two sides have a link.
   * @param {EntityManager} manager - The manager to read through.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<SubIssuePair[]>} The pairs waiting for a push.
   */
  async listAwaitingPush(manager: EntityManager, issueId: number): Promise<SubIssuePair[]> {
    const rows: Array<{ parent_issue_id: number; child_issue_id: number }> = await manager.query(
      'SELECT s.parent_issue_id, s.child_issue_id FROM issues_sub_issues s '
      + 'WHERE s.synced_at IS NULL AND s.sync_failed_reason IS NULL AND (s.parent_issue_id = ? OR s.child_issue_id = ?) '
      + 'AND EXISTS (SELECT 1 FROM issues_github_links WHERE issue_id = s.parent_issue_id) '
      + 'AND EXISTS (SELECT 1 FROM issues_github_links WHERE issue_id = s.child_issue_id)',
      [issueId, issueId],
    );

    return rows.map((row) => ({ parentIssueId: row.parent_issue_id, childIssueId: row.child_issue_id }));
  }

  /**
   * Forgets the push state of every row where the issue is either side (it was unlinked).
   * @param {EntityManager} manager - The unlink transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<void>}
   */
  async resetForIssue(manager: EntityManager, issueId: number): Promise<void> {
    await manager.query(
      'UPDATE issues_sub_issues SET synced_at = NULL, sync_failed_reason = NULL WHERE parent_issue_id = ? OR child_issue_id = ?',
      [issueId, issueId],
    );
  }

  /**
   * Locks (`FOR UPDATE`) every row where the issue is either side.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<void>}
   */
  async lockForIssue(manager: EntityManager, issueId: number): Promise<void> {
    await manager.query('SELECT id FROM issues_sub_issues WHERE parent_issue_id = ? OR child_issue_id = ? FOR UPDATE', [issueId, issueId]);
  }

  /**
   * Deletes every row where the issue is either side (the issue-delete cascade).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<void>}
   */
  async deleteForIssue(manager: EntityManager, issueId: number): Promise<void> {
    await manager.query('DELETE FROM issues_sub_issues WHERE parent_issue_id = ? OR child_issue_id = ?', [issueId, issueId]);
  }

  /**
   * Locks (`FOR UPDATE`) every row touching a project's issues.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<void>}
   */
  async lockForProjectIssues(manager: EntityManager, projectId: number): Promise<void> {
    await manager.query(
      `SELECT id FROM issues_sub_issues WHERE parent_issue_id IN (${PROJECT_ISSUE_IDS}) OR child_issue_id IN (${PROJECT_ISSUE_IDS}) FOR UPDATE`,
      [projectId, projectId],
    );
  }

  /**
   * Deletes every row touching a project's issues (the project-delete cascade).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<void>}
   */
  async deleteForProjectIssues(manager: EntityManager, projectId: number): Promise<void> {
    await manager.query(
      `DELETE FROM issues_sub_issues WHERE parent_issue_id IN (${PROJECT_ISSUE_IDS}) OR child_issue_id IN (${PROJECT_ISSUE_IDS})`,
      [projectId, projectId],
    );
  }

  /**
   * Locks (`FOR UPDATE`) every row touching a user's issues.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} userId - The user.
   * @returns {Promise<void>}
   */
  async lockForUserIssues(manager: EntityManager, userId: number): Promise<void> {
    await manager.query(
      `SELECT id FROM issues_sub_issues WHERE parent_issue_id IN (${USER_ISSUE_IDS}) OR child_issue_id IN (${USER_ISSUE_IDS}) FOR UPDATE`,
      [userId, userId],
    );
  }

  /**
   * Deletes every row touching a user's issues (the `user.deleted` cascade).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} userId - The user.
   * @returns {Promise<void>}
   */
  async deleteForUserIssues(manager: EntityManager, userId: number): Promise<void> {
    await manager.query(
      `DELETE FROM issues_sub_issues WHERE parent_issue_id IN (${USER_ISSUE_IDS}) OR child_issue_id IN (${USER_ISSUE_IDS})`,
      [userId, userId],
    );
  }

  /**
   * @param {EntityManager} manager - The manager to read through.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<number[][]>} The issue's descendants, one non-empty list per level.
   */
  async #levelsBelow(manager: EntityManager, issueId: number): Promise<number[][]> {
    const seen = new Set<number>([issueId]);
    const levels: number[][] = [];
    let level = [issueId];

    while (level.length > 0) {
      const rows = await manager.getRepository(IssueSubIssue).find({ where: { parentIssueId: In(level) } });

      level = rows.map((row) => row.childIssueId).filter((id) => !seen.has(id));
      level.forEach((id) => seen.add(id));
      if (level.length > 0) levels.push(level);
    }

    return levels;
  }
}
