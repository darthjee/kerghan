import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, type SelectQueryBuilder } from 'typeorm';
import { IssueQueueEntry } from './entities/issue-queue-entry.entity.js';
import { IssueQueue } from './entities/issue-queue.entity.js';
import type { Issue } from './entities/issue.entity.js';
import type { IssueListRecord } from './issue-store.js';
import { IssuesAccess } from './issues-access.js';

/** One page request. */
export interface QueuePageInput {
  page: number;
  perPage: number;
}

/** One entry of a queue, with what its wire shape needs. */
export interface QueueEntryRecord {
  position: number;
  /** The public id of the issue's project. */
  projectUuid: string;
  projectName: string;
  /** The listing row of the issue (no `body`). */
  issue: IssueListRecord;
}

/** The raw columns a scoped entry read adds to the issue's. */
interface EntryRawRow {
  position: number;
  projectUuid: string;
  projectName: string;
}

/** The issue columns of a listing row: `body` is never selected. */
const LISTING_COLUMNS = [
  'issue.id', 'issue.uuid', 'issue.projectId', 'issue.title', 'issue.state', 'issue.createdAt', 'issue.updatedAt',
];

/**
 * The reads of queues and their entries. Queues are resolved by the caller through `IssuesAccess`;
 * entry and id reads also join through `IssuesAccess.ownIssuesQuery`, so only issues of the
 * caller's live projects are returned. Nothing here writes or enqueues a job.
 */
@Injectable()
export class IssueQueueReadStore {
  /**
   * @param {IssuesAccess} access - The single access check, which scopes the issue reads.
   * @param {Repository<IssueQueue>} queues - The default-connection queue repository.
   * @param {Repository<IssueQueueEntry>} entries - The default-connection entry repository.
   */
  constructor(
    private readonly access: IssuesAccess,
    @InjectRepository(IssueQueue) private readonly queues: Repository<IssueQueue>,
    @InjectRepository(IssueQueueEntry) private readonly entries: Repository<IssueQueueEntry>,
  ) {}

  /**
   * One page of the user's queues, ordered by name, then id. The `user_id` filter is this
   * listing's own scope. A page past the end is empty.
   * @param {number} userId - The owner.
   * @param {QueuePageInput} input - The page and page size.
   * @returns {Promise<{ queues: IssueQueue[], total: number }>} The page and the total.
   */
  async page(userId: number, input: QueuePageInput): Promise<{ queues: IssueQueue[]; total: number }> {
    const [queues, total] = await this.queues.findAndCount({
      where: { userId },
      order: { name: 'ASC', id: 'ASC' },
      skip: (input.page - 1) * input.perPage,
      take: input.perPage,
    });

    return { queues, total };
  }

  /**
   * How many entries each of the queues holds, in one grouped query.
   * @param {number[]} queueIds - The queues' internal ids.
   * @returns {Promise<Map<number, number>>} The count by queue id; an empty queue has no item.
   */
  async entryCounts(queueIds: number[]): Promise<Map<number, number>> {
    if (queueIds.length === 0) return new Map();

    const rows = await this.entries.createQueryBuilder('entry')
      .select('entry.queue_id', 'queueId')
      .addSelect('COUNT(*)', 'total')
      .where('entry.queue_id IN (:...queueIds)', { queueIds })
      .groupBy('entry.queue_id')
      .getRawMany<{ queueId: number; total: string }>();

    return new Map(rows.map((row) => [Number(row.queueId), Number(row.total)]));
  }

  /**
   * @param {number[]} queueIds - The queues' internal ids.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<Set<number>>} The ids of those queues that hold the issue, in one query.
   */
  async queuesHolding(queueIds: number[], issueId: number): Promise<Set<number>> {
    if (queueIds.length === 0) return new Set();

    const rows = await this.entries.find({ select: { queueId: true }, where: { queueId: In(queueIds), issueId } });

    return new Set(rows.map((row) => row.queueId));
  }

  /**
   * One page of a queue's entries, by position. A page past the end is empty.
   * @param {number} userId - The owner.
   * @param {number} queueId - The internal id of a queue of this user.
   * @param {QueuePageInput} input - The page and page size.
   * @returns {Promise<{ entries: QueueEntryRecord[], total: number }>} The page and the total.
   */
  async entryPage(userId: number, queueId: number, input: QueuePageInput): Promise<{ entries: QueueEntryRecord[]; total: number }> {
    const builder = this.#queueIssues(userId, queueId);
    const total = await builder.getCount();
    const entries = await this.#records(builder.offset((input.page - 1) * input.perPage).limit(input.perPage));

    return { entries, total };
  }

  /**
   * @param {number} userId - The owner.
   * @param {number} queueId - The internal id of a queue of this user.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<QueueEntryRecord | null>} The issue's entry, or `null` when it is gone.
   */
  async entry(userId: number, queueId: number, issueId: number): Promise<QueueEntryRecord | null> {
    const records = await this.#records(this.#queueIssues(userId, queueId).andWhere('issue.id = :issueId', { issueId }));

    return records[0] ?? null;
  }

  /**
   * @param {number} userId - The owner.
   * @param {number} queueId - The internal id of a queue of this user.
   * @returns {Promise<string[]>} The public ids of the queue's whole membership, in queue order.
   */
  async issueUuids(userId: number, queueId: number): Promise<string[]> {
    const rows = await this.#queueIssues(userId, queueId)
      .select('issue.uuid', 'uuid')
      .getRawMany<{ uuid: string }>();

    return rows.map((row) => row.uuid);
  }

  /**
   * @param {number} userId - The owner.
   * @param {number} queueId - The queue's internal id.
   * @returns {SelectQueryBuilder<Issue>} The caller's live issues of the queue, in queue order.
   */
  #queueIssues(userId: number, queueId: number): SelectQueryBuilder<Issue> {
    return this.access.ownIssuesQuery(userId)
      .innerJoin(IssueQueueEntry, 'entry', 'entry.issue_id = issue.id')
      .andWhere('entry.queue_id = :queueId', { queueId })
      .orderBy('entry.position', 'ASC');
  }

  /**
   * Loads the scoped rows with their position and project, one row per issue.
   * @param {SelectQueryBuilder<Issue>} builder - The narrowed queue query.
   * @returns {Promise<QueueEntryRecord[]>} The records, in the builder's order.
   */
  async #records(builder: SelectQueryBuilder<Issue>): Promise<QueueEntryRecord[]> {
    const { entities, raw } = await builder
      .select(LISTING_COLUMNS)
      .addSelect('entry.position', 'position')
      .addSelect('project.uuid', 'projectUuid')
      .addSelect('project.name', 'projectName')
      .getRawAndEntities<EntryRawRow>();

    return entities.map((issue, index) => ({
      position: Number(raw[index].position),
      projectUuid: raw[index].projectUuid,
      projectName: raw[index].projectName,
      issue,
    }));
  }
}
