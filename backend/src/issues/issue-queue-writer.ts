import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { duplicateEntryIndex, QUEUE_ENTRY_ISSUE_INDEX, QUEUE_NAME_INDEX } from './duplicate-entry.js';
import type { IssueQueueEntry } from './entities/issue-queue-entry.entity.js';
import type { IssueQueue } from './entities/issue-queue.entity.js';
import { IssueQueueEntryStore, type QueueMember } from './issue-queue-entry-store.js';
import { MAX_ENTRIES_PER_QUEUE, MAX_QUEUES_PER_USER } from './issue-queue-limits.js';
import { IssueQueueStore } from './issue-queue-store.js';
import { IssuesAccess } from './issues-access.js';
import { stampOf } from './timestamps.js';
import { AccountHandleService } from '../auth/account-handle.service.js';
import { Clock } from '../core/clock.js';

/** How a queue creation ended. `no_user`: the user was deleted meanwhile, nothing was created. */
export type QueueCreation = { kind: 'created'; queue: IssueQueue } | { kind: 'limit' | 'name_taken' | 'no_user' };
/** How a rename ended. A rename to the stored value writes nothing and counts as `renamed`. */
export type QueueRename = { kind: 'renamed'; queue: IssueQueue } | { kind: 'name_taken' };
/** How an add ended. */
export type QueueAddition = { kind: 'added'; entry: IssueQueueEntry } | { kind: 'already_exists' | 'limit' };
/** How a removal ended. */
export type QueueRemoval = { kind: 'removed' | 'not_in_queue' };
/** How a reorder ended. `stale`: the list is not exactly the membership; nothing was written. */
export type QueueReorder = { kind: 'reordered' | 'stale' };

/**
 * Every queue write, each in one `READ COMMITTED` transaction that takes the queue row `FOR UPDATE`
 * first among queue data (`docs/agents/specs/issue-queues/data-model.md#concurrency-and-lock-order`).
 * Refusals are returned as outcomes, mapped to HTTP by the caller; a missing or foreign queue or
 * issue throws its `404`. Nothing here logs names or ids of claims, and nothing is rate limited here.
 */
@Injectable()
export class IssueQueueWriter {
  /**
   * @param {DataSource} dataSource - Opens the transactions.
   * @param {IssuesAccess} access - Resolves the caller's own queues and issues.
   * @param {IssueQueueStore} queues - The `issues_queues` reads and writes.
   * @param {IssueQueueEntryStore} entries - The entries and their positions.
   * @param {AccountHandleService} accounts - The exclusive user-row lock of the queue cap.
   * @param {Clock} clock - The time source of the timestamps.
   */
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: IssuesAccess,
    private readonly queues: IssueQueueStore,
    private readonly entries: IssueQueueEntryStore,
    private readonly accounts: AccountHandleService,
    private readonly clock: Clock,
  ) {}

  /**
   * Creates a queue. The user row lock serializes the user's creations, so the cap holds.
   * @param {number} userId - The session's user.
   * @param {string} name - The validated, trimmed name.
   * @returns {Promise<QueueCreation>} The outcome.
   */
  create(userId: number, name: string): Promise<QueueCreation> {
    return this.#mapDuplicate<QueueCreation>(QUEUE_NAME_INDEX, { kind: 'name_taken' }, async (manager) => {
      if (!(await this.accounts.lockExistingUserForUpdate(userId, manager))) return { kind: 'no_user' };
      if (await this.queues.countForUser(manager, userId) >= MAX_QUEUES_PER_USER) return { kind: 'limit' };

      const now = stampOf(this.clock);
      const queue = await this.queues.insert(manager, { uuid: randomUUID(), userId, name, createdAt: now, updatedAt: now });

      return { kind: 'created', queue };
    });
  }

  /**
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @param {string} name - The validated, trimmed name.
   * @returns {Promise<QueueRename>} The outcome.
   * @throws {NotFoundException} `NOT_FOUND` for a missing or another user's queue.
   */
  rename(userId: number, queueUuid: string, name: string): Promise<QueueRename> {
    return this.#mapDuplicate<QueueRename>(QUEUE_NAME_INDEX, { kind: 'name_taken' }, async (manager) => {
      const queue = await this.#lockQueue(userId, queueUuid, manager);

      if (queue.name === name) return { kind: 'renamed', queue };

      const updatedAt = stampOf(this.clock);

      await this.queues.update(manager, queue.id, updatedAt, name);

      return { kind: 'renamed', queue: Object.assign(queue, { name, updatedAt }) };
    });
  }

  /**
   * Deletes the queue's entries, then the queue. No issue, claim or other queue changes.
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @returns {Promise<void>}
   * @throws {NotFoundException} `NOT_FOUND` for a missing or another user's queue.
   */
  delete(userId: number, queueUuid: string): Promise<void> {
    return this.#transaction(async (manager) => {
      const queue = await this.#lockQueue(userId, queueUuid, manager);

      await this.entries.deleteForQueue(manager, queue.id);
      await this.queues.delete(manager, queue.id);
    });
  }

  /**
   * Appends an issue of the caller's live projects, in any state. Locks the issue's project, the
   * issue, then the queue.
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @param {string} issueUuid - The issue's public id.
   * @returns {Promise<QueueAddition>} The outcome; a repeat is refused before the cap.
   * @throws {NotFoundException} `NOT_FOUND` for the queue or the issue.
   */
  add(userId: number, queueUuid: string, issueUuid: string): Promise<QueueAddition> {
    return this.#mapDuplicate<QueueAddition>(QUEUE_ENTRY_ISSUE_INDEX, { kind: 'already_exists' }, async (manager) => {
      await this.access.findOwnQueue(userId, queueUuid, manager);

      const issue = await this.access.lockOwnIssue(userId, issueUuid, manager);
      const queue = await this.#lockQueue(userId, queueUuid, manager);

      if (await this.entries.find(manager, queue.id, issue.id)) return { kind: 'already_exists' };

      const count = await this.entries.count(manager, queue.id);

      if (count >= MAX_ENTRIES_PER_QUEUE) return { kind: 'limit' };

      const now = stampOf(this.clock);
      const entry = await this.entries.insert(manager, { queueId: queue.id, issueId: issue.id, position: count + 1, createdAt: now });

      await this.queues.update(manager, queue.id, now);

      return { kind: 'added', entry };
    });
  }

  /**
   * Removes an issue from the queue and renumbers. Locks the queue only.
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @param {string} issueUuid - The issue's public id.
   * @returns {Promise<QueueRemoval>} The outcome.
   * @throws {NotFoundException} `NOT_FOUND` for the queue or the issue.
   */
  remove(userId: number, queueUuid: string, issueUuid: string): Promise<QueueRemoval> {
    return this.#transaction<QueueRemoval>(async (manager) => {
      const queue = await this.#lockQueue(userId, queueUuid, manager);
      const issue = await this.access.findOwnIssue(userId, issueUuid, manager);
      const entry = await this.entries.find(manager, queue.id, issue.id);

      if (!entry) return { kind: 'not_in_queue' };

      await this.entries.remove(manager, entry);
      await this.queues.update(manager, queue.id, stampOf(this.clock));

      return { kind: 'removed' };
    });
  }

  /**
   * Rewrites the queue's order, all or nothing. The stored order writes nothing.
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @param {string[]} issueUuids - The complete membership in its new order, each id once.
   * @returns {Promise<QueueReorder>} The outcome.
   * @throws {NotFoundException} `NOT_FOUND` for a missing or another user's queue.
   */
  reorder(userId: number, queueUuid: string, issueUuids: string[]): Promise<QueueReorder> {
    return this.#transaction<QueueReorder>(async (manager) => {
      const queue = await this.#lockQueue(userId, queueUuid, manager);
      const members = await this.entries.members(manager, queue.id);
      const ordered = orderOf(members, issueUuids);

      if (ordered === null) return { kind: 'stale' };
      if (ordered.every((id, index) => id === members[index].id)) return { kind: 'reordered' };

      await this.entries.reorder(manager, queue.id, ordered);
      await this.queues.update(manager, queue.id, stampOf(this.clock));

      return { kind: 'reordered' };
    });
  }

  /**
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @param {EntityManager} manager - The transaction's manager.
   * @returns {Promise<IssueQueue>} The caller's queue, locked `FOR UPDATE`.
   */
  #lockQueue(userId: number, queueUuid: string, manager: EntityManager): Promise<IssueQueue> {
    return this.access.findOwnQueue(userId, queueUuid, manager, { lock: true });
  }

  /**
   * @param {(manager: EntityManager) => Promise<T>} work - The write.
   * @returns {Promise<T>} The result of `work`, run in one `READ COMMITTED` transaction.
   */
  #transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.dataSource.transaction('READ COMMITTED', work);
  }

  /**
   * Runs a write and maps the violation of one unique index to its outcome, so that the duplicated
   * value (MySQL's message carries it) is never logged.
   * @param {string} index - The unique index the write can hit.
   * @param {T} outcome - The outcome of that violation.
   * @param {(manager: EntityManager) => Promise<T>} work - The write.
   * @returns {Promise<T>} The result of `work`, or `outcome`.
   */
  async #mapDuplicate<T>(index: string, outcome: T, work: (manager: EntityManager) => Promise<T>): Promise<T> {
    try {
      return await this.#transaction(work);
    } catch (error) {
      if (duplicateEntryIndex(error) === index) return outcome;

      throw error;
    }
  }
}

/**
 * @param {QueueMember[]} members - The queue's entries.
 * @param {string[]} issueUuids - The requested order.
 * @returns {number[] | null} The entry ids in the requested order, or `null` unless the list names
 *   exactly the membership, each id once.
 */
function orderOf(members: QueueMember[], issueUuids: string[]): number[] | null {
  if (members.length !== issueUuids.length) return null;

  const idByUuid = new Map(members.map((member) => [member.issueUuid.toLowerCase(), member.id]));
  const ids = new Set<number>();

  for (const uuid of issueUuids) {
    const id = idByUuid.get(uuid.toLowerCase());

    if (id === undefined) return null;
    ids.add(id);
  }

  return ids.size === members.length ? [...ids] : null;
}
