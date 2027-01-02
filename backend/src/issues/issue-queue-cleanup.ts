import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { IssueQueueEntryStore } from './issue-queue-entry-store.js';

// Named SQL constants only (docs/agents/modules/issues/security.md#review-checklist, item 7).
const PROJECT_ISSUE_IDS = 'SELECT id FROM issues WHERE project_id = ?';
const QUEUE_IDS_OF_ISSUES = 'SELECT DISTINCT queue_id AS id FROM issues_queue_entries WHERE issue_id IN (?)';
const USER_QUEUE_IDS = 'SELECT id FROM issues_queues WHERE user_id = ?';
const LOCK_QUEUES = 'SELECT id FROM issues_queues WHERE id IN (?) ORDER BY id FOR UPDATE';
const DELETE_QUEUE_ENTRIES_OF_ISSUES = 'DELETE FROM issues_queue_entries WHERE queue_id IN (?) AND issue_id IN (?)';
const DELETE_ENTRIES_OF_QUEUES = 'DELETE FROM issues_queue_entries WHERE queue_id IN (?)';
const DELETE_QUEUES = 'DELETE FROM issues_queues WHERE id IN (?)';

/**
 * The queue cleanup of the deletions of issues, projects and users
 * (`docs/agents/specs/issue-queues/data-model.md#cleanup`). Queues and their entries are the last
 * steps of the module's lock order (projects, issues, dependencies, sub-issues, links, markers,
 * queues by ascending id, queue entries): every method runs in the deleting `READ COMMITTED`
 * transaction, after it took the earlier locks. Deletion does not move a queue's `updated_at`.
 */
@Injectable()
export class IssueQueueCleanup {
  /**
   * @param {IssueQueueEntryStore} entries - Renumbers the queues that lost entries.
   */
  constructor(private readonly entries: IssueQueueEntryStore) {}

  /**
   * Removes the issues from every queue holding them and renumbers those queues.
   * @param {EntityManager} manager - The deleting transaction's manager.
   * @param {number[]} issueIds - The internal ids of the issues being deleted.
   * @returns {Promise<void>}
   */
  async removeForIssues(manager: EntityManager, issueIds: number[]): Promise<void> {
    if (issueIds.length === 0) return;

    const queueIds = await this.#lock(manager, QUEUE_IDS_OF_ISSUES, issueIds);

    if (queueIds.length === 0) return;

    await manager.query(DELETE_QUEUE_ENTRIES_OF_ISSUES, [queueIds, issueIds]);
    await this.entries.compact(manager, queueIds);
  }

  /**
   * The same for all of a project's issues; runs before the issues are deleted.
   * @param {EntityManager} manager - The deleting transaction's manager.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<void>}
   */
  async removeForProject(manager: EntityManager, projectId: number): Promise<void> {
    const rows: Array<{ id: number }> = await manager.query(PROJECT_ISSUE_IDS, [projectId]);

    await this.removeForIssues(manager, rows.map((row) => row.id));
  }

  /**
   * The `user.deleted` cascade: the entries, then the queues of the user.
   * @param {EntityManager} manager - The cleanup transaction's manager.
   * @param {number} userId - The user.
   * @returns {Promise<void>}
   */
  async deleteForUser(manager: EntityManager, userId: number): Promise<void> {
    const queueIds = await this.#lock(manager, USER_QUEUE_IDS, userId);

    if (queueIds.length === 0) return;

    await manager.query(DELETE_ENTRIES_OF_QUEUES, [queueIds]);
    await manager.query(DELETE_QUEUES, [queueIds]);
  }

  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {string} select - The named query finding the queue ids.
   * @param {number | number[]} parameter - Its one bound value.
   * @returns {Promise<number[]>} The ids of those queues, now locked `FOR UPDATE` in ascending order.
   */
  async #lock(manager: EntityManager, select: string, parameter: number | number[]): Promise<number[]> {
    const found: Array<{ id: number }> = await manager.query(select, [parameter]);

    if (found.length === 0) return [];

    const locked: Array<{ id: number }> = await manager.query(LOCK_QUEUES, [found.map((row) => row.id)]);

    return locked.map((row) => row.id);
  }
}
