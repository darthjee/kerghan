import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, type EntityManager, type Repository } from 'typeorm';
import { IssueLabel } from './entities/issue-label.entity.js';
import { labelKey, labelsByKey, sameLabels } from '../core/label-key.js';

// Named SQL constants only (docs/agents/modules/issues/security.md#review-checklist, item 7).
const PROJECT_ISSUE_IDS = 'SELECT id FROM issues WHERE project_id = ?';
const USER_PROJECT_IDS = 'SELECT id FROM issues_projects WHERE user_id = ?';
const USER_ISSUE_IDS = `SELECT id FROM issues WHERE project_id IN (${USER_PROJECT_IDS})`;

/**
 * The reads and writes of `issues_labels` (`docs/agents/specs/next-workable-issue/labels.md#storage`).
 * Every write runs in the caller's transaction, under the lock of the issue (or of the project, for
 * a cascade). Label names are never logged.
 */
@Injectable()
export class IssueLabelStore {
  /**
   * @param {Repository<IssueLabel>} labels - The default-connection label repository.
   */
  constructor(@InjectRepository(IssueLabel) private readonly labels: Repository<IssueLabel>) {}

  /**
   * The labels of many issues in one query, each list ordered by `labelKey`. An issue without
   * labels has no entry.
   * @param {number[]} issueIds - The issues' internal ids.
   * @param {EntityManager} [manager] - The transaction manager to read through.
   * @returns {Promise<Map<number, string[]>>} The names by issue id.
   */
  async forIssues(issueIds: number[], manager?: EntityManager): Promise<Map<number, string[]>> {
    const byIssue = new Map<number, string[]>();

    if (issueIds.length === 0) return byIssue;

    const repository = manager ? manager.getRepository(IssueLabel) : this.labels;
    const rows = await repository.find({ where: { issueId: In(issueIds) }, order: { issueId: 'ASC', nameKey: 'ASC' } });

    for (const row of rows) byIssue.set(row.issueId, [...byIssue.get(row.issueId) ?? [], row.name]);

    return byIssue;
  }

  /**
   * The labels of one issue, ordered by `labelKey`.
   * @param {number} issueId - The issue's internal id.
   * @param {EntityManager} [manager] - The transaction manager to read through.
   * @returns {Promise<string[]>} The names.
   */
  async forIssue(issueId: number, manager?: EntityManager): Promise<string[]> {
    return (await this.forIssues([issueId], manager)).get(issueId) ?? [];
  }

  /**
   * Makes the issue's set exactly `names`: kept keys take the given spelling, new ones are
   * inserted, the others deleted. Names that share a key collapse to the first one. The caller
   * holds the issue row lock. The rows are inserted before the delete, so two writers of different
   * issues cannot deadlock on each other's gap locks.
   * @param {EntityManager} manager - The writing transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @param {string[]} names - The new set.
   * @param {Date} createdAt - `created_at` of the inserted rows (whole seconds).
   * @returns {Promise<void>}
   */
  async replace(manager: EntityManager, issueId: number, names: string[], createdAt: Date): Promise<void> {
    const wanted = [...labelsByKey(names).values()];

    if (wanted.length === 0) return this.deleteForIssue(manager, issueId);

    await manager.query(
      'INSERT INTO issues_labels (issue_id, name, name_key, created_at) VALUES '
      + wanted.map(() => '(?, ?, ?, ?)').join(', ')
      + ' AS new ON DUPLICATE KEY UPDATE name = new.name',
      wanted.flatMap((name) => [issueId, name, labelKey(name), createdAt]),
    );
    await manager.query('DELETE FROM issues_labels WHERE issue_id = ? AND name_key NOT IN (?)', [issueId, wanted.map(labelKey)]);
  }

  /**
   * The set an edit would write. The caller holds the issue row lock and reads committed rows.
   * @param {EntityManager} manager - The editing transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @param {string[] | undefined} names - The requested set, `undefined` when the edit has none.
   * @returns {Promise<string[] | null>} The requested set, or `null` when there is nothing to
   *   write (absent, or equal to the stored one by `labelKey`).
   */
  async changedSet(manager: EntityManager, issueId: number, names: string[] | undefined): Promise<string[] | null> {
    if (names === undefined) return null;

    return sameLabels(await this.forIssue(issueId, manager), names) ? null : names;
  }

  /**
   * The issue-delete cascade.
   * @param {EntityManager} manager - The deleting transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<void>}
   */
  async deleteForIssue(manager: EntityManager, issueId: number): Promise<void> {
    await manager.query('DELETE FROM issues_labels WHERE issue_id = ?', [issueId]);
  }

  /**
   * The project-delete cascade; runs before the issues are deleted.
   * @param {EntityManager} manager - The deleting transaction's manager.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<void>}
   */
  async deleteForProjectIssues(manager: EntityManager, projectId: number): Promise<void> {
    await manager.query(`DELETE FROM issues_labels WHERE issue_id IN (${PROJECT_ISSUE_IDS})`, [projectId]);
  }

  /**
   * The `user.deleted` cascade; runs before the issues are deleted.
   * @param {EntityManager} manager - The cleanup transaction's manager.
   * @param {number} userId - The user.
   * @returns {Promise<void>}
   */
  async deleteForUserIssues(manager: EntityManager, userId: number): Promise<void> {
    await manager.query(`DELETE FROM issues_labels WHERE issue_id IN (${USER_ISSUE_IDS})`, [userId]);
  }
}
