import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { IssueQueue } from './entities/issue-queue.entity.js';

/** The values of a new queue. */
export interface NewQueue {
  /** The public queue id. */
  uuid: string;
  userId: number;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * The reads and writes of `issues_queues`. Every method runs in the caller's transaction, under the
 * user row lock (creation) or the queue row lock. Ownership is resolved by `IssuesAccess`.
 */
@Injectable()
export class IssueQueueStore {
  /**
   * @param {EntityManager} manager - The creating transaction's manager.
   * @param {number} userId - The owner.
   * @returns {Promise<number>} How many queues the user has.
   */
  countForUser(manager: EntityManager, userId: number): Promise<number> {
    return manager.getRepository(IssueQueue).countBy({ userId });
  }

  /**
   * @param {EntityManager} manager - The creating transaction's manager.
   * @param {NewQueue} queue - The new queue.
   * @returns {Promise<IssueQueue>} The stored queue.
   */
  insert(manager: EntityManager, queue: NewQueue): Promise<IssueQueue> {
    const repository = manager.getRepository(IssueQueue);

    return repository.save(repository.create({ ...queue }));
  }

  /**
   * Moves the queue's `updated_at` (a rename or a membership or order change).
   * @param {EntityManager} manager - The writing transaction's manager.
   * @param {number} queueId - The queue's internal id.
   * @param {Date} updatedAt - The write's instant.
   * @param {string} [name] - The new name, on a rename.
   * @returns {Promise<void>}
   */
  async update(manager: EntityManager, queueId: number, updatedAt: Date, name?: string): Promise<void> {
    await manager.getRepository(IssueQueue).update({ id: queueId }, { updatedAt, ...(name === undefined ? {} : { name }) });
  }

  /**
   * Deletes the queue row. Its entries are deleted first, by the caller.
   * @param {EntityManager} manager - The deleting transaction's manager.
   * @param {number} queueId - The queue's internal id.
   * @returns {Promise<void>}
   */
  async delete(manager: EntityManager, queueId: number): Promise<void> {
    await manager.getRepository(IssueQueue).delete({ id: queueId });
  }
}
