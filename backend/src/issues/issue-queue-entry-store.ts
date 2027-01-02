import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { IssueQueueEntry } from './entities/issue-queue-entry.entity.js';

// Named SQL constants only (docs/agents/modules/issues/security.md#review-checklist, item 7).
// Positions change in two steps through negative temporary values, so that no row ever hits the
// unique (`queue_id`, `position`) index on a transient value.
const NEGATE_QUEUE_POSITIONS = 'UPDATE issues_queue_entries SET position = -position WHERE queue_id = ?';
const ASSIGN_QUEUE_POSITIONS = 'UPDATE issues_queue_entries AS entry '
  + "JOIN JSON_TABLE(?, '$[*]' COLUMNS (position FOR ORDINALITY, id INT PATH '$')) AS ordered ON ordered.id = entry.id "
  + 'SET entry.position = ordered.position';
const NEGATE_COMPACTED_POSITIONS = 'UPDATE issues_queue_entries AS entry '
  + 'JOIN (SELECT id, ROW_NUMBER() OVER (PARTITION BY queue_id ORDER BY position) AS dense '
  + 'FROM issues_queue_entries WHERE queue_id IN (?)) AS ranked ON ranked.id = entry.id '
  + 'SET entry.position = -ranked.dense WHERE entry.position <> ranked.dense';
const RESTORE_COMPACTED_POSITIONS = 'UPDATE issues_queue_entries SET position = -position WHERE queue_id IN (?) AND position < 0';
const QUEUE_MEMBERS = 'SELECT entry.id AS id, issue.uuid AS issueUuid FROM issues_queue_entries AS entry '
  + 'JOIN issues AS issue ON issue.id = entry.issue_id WHERE entry.queue_id = ? ORDER BY entry.position';

/** One entry of a queue, named by its issue's public id. */
export interface QueueMember {
  /** The entry's internal id. */
  id: number;
  issueUuid: string;
}

/**
 * The reads and writes of `issues_queue_entries`. Every method runs in the caller's transaction,
 * under the queue row lock, and positions stay dense (`1..n`) once it commits. Writes are
 * set-based: never one round trip per entry.
 */
@Injectable()
export class IssueQueueEntryStore {
  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} queueId - The queue's internal id.
   * @returns {Promise<number>} How many entries the queue holds.
   */
  count(manager: EntityManager, queueId: number): Promise<number> {
    return manager.getRepository(IssueQueueEntry).countBy({ queueId });
  }

  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} queueId - The queue's internal id.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<IssueQueueEntry | null>} The issue's entry in the queue, if any.
   */
  find(manager: EntityManager, queueId: number, issueId: number): Promise<IssueQueueEntry | null> {
    return manager.getRepository(IssueQueueEntry).findOneBy({ queueId, issueId });
  }

  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {Omit<IssueQueueEntry, 'id'>} entry - The new entry, at position `count + 1`.
   * @returns {Promise<IssueQueueEntry>} The stored entry.
   */
  insert(manager: EntityManager, entry: Omit<IssueQueueEntry, 'id'>): Promise<IssueQueueEntry> {
    const repository = manager.getRepository(IssueQueueEntry);

    return repository.save(repository.create({ ...entry }));
  }

  /**
   * Deletes one entry and renumbers the ones after it.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {IssueQueueEntry} entry - The entry.
   * @returns {Promise<void>}
   */
  async remove(manager: EntityManager, entry: IssueQueueEntry): Promise<void> {
    await manager.getRepository(IssueQueueEntry).delete({ id: entry.id });
    await this.compact(manager, [entry.queueId]);
  }

  /**
   * Renumbers the queues' entries to `1..n`, keeping their relative order.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number[]} queueIds - The queues' internal ids.
   * @returns {Promise<void>}
   */
  async compact(manager: EntityManager, queueIds: number[]): Promise<void> {
    if (queueIds.length === 0) return;

    await manager.query(NEGATE_COMPACTED_POSITIONS, [queueIds]);
    await manager.query(RESTORE_COMPACTED_POSITIONS, [queueIds]);
  }

  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} queueId - The queue's internal id.
   * @returns {Promise<QueueMember[]>} The whole membership, in queue order.
   */
  members(manager: EntityManager, queueId: number): Promise<QueueMember[]> {
    return manager.query(QUEUE_MEMBERS, [queueId]);
  }

  /**
   * Writes the new order of a queue.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} queueId - The queue's internal id.
   * @param {number[]} entryIds - Every entry of the queue, in its new order.
   * @returns {Promise<void>}
   */
  async reorder(manager: EntityManager, queueId: number, entryIds: number[]): Promise<void> {
    await manager.query(NEGATE_QUEUE_POSITIONS, [queueId]);
    await manager.query(ASSIGN_QUEUE_POSITIONS, [JSON.stringify(entryIds)]);
  }

  /**
   * Deletes every entry of a queue (queue deletion).
   * @param {EntityManager} manager - The deleting transaction's manager.
   * @param {number} queueId - The queue's internal id.
   * @returns {Promise<void>}
   */
  async deleteForQueue(manager: EntityManager, queueId: number): Promise<void> {
    await manager.getRepository(IssueQueueEntry).delete({ queueId });
  }
}
