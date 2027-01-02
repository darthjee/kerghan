import { Injectable } from '@nestjs/common';
import { IssueEditRateLimiter } from './issue-edit-rate-limiter.js';
import { issueNotFound } from './issue-http-errors.js';
import { IssueQueueEntryPresenter } from './issue-queue-entry-presenter.js';
import {
  queueEntriesLimitReached,
  queueEntryAlreadyExists,
  queueEntryNotFound,
  queueReorderStale,
} from './issue-queue-http-errors.js';
import { IssueQueueReadStore } from './issue-queue-read-store.js';
import {
  queueEntryListingResponse,
  queueIssueIdsResponse,
  type QueueEntryListingResponse,
  type QueueEntryResponse,
  type QueueIssueIdsResponse,
} from './issue-queue-response.js';
import { consumeQueueWrite } from './issue-queue-write-limit.js';
import { IssueQueueWriter } from './issue-queue-writer.js';
import { IssuesAccess } from './issues-access.js';
import type { ListQueueEntriesInput } from './types/queues-api.types.js';

/**
 * The entry routes' business logic (`docs/agents/specs/issue-queues/api.md`): the one surface of the
 * queue entry controller. Writes are rate limited before any lookup and their outcomes mapped to
 * HTTP errors; reads write and enqueue nothing. No issue content is logged.
 */
@Injectable()
export class IssueQueueEntriesService {
  /**
   * @param {IssuesAccess} access - Resolves the caller's own queues.
   * @param {IssueQueueReadStore} reads - The queue and entry reads.
   * @param {IssueQueueEntryPresenter} presenter - Entry rows to wire entries.
   * @param {IssueQueueWriter} writer - The queue writes.
   * @param {IssueEditRateLimiter} limiter - The per-user issue edit window.
   */
  constructor(
    private readonly access: IssuesAccess,
    private readonly reads: IssueQueueReadStore,
    private readonly presenter: IssueQueueEntryPresenter,
    private readonly writer: IssueQueueWriter,
    private readonly limiter: IssueEditRateLimiter,
  ) {}

  /**
   * One page of a queue's entries, by position.
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @param {ListQueueEntriesInput} input - The validated page and page size.
   * @returns {Promise<QueueEntryListingResponse>} `{ entries, pagination }`; a page past the end is empty.
   * @throws {NotFoundException} `NOT_FOUND` for a missing or another user's queue.
   */
  async list(userId: number, queueUuid: string, input: ListQueueEntriesInput): Promise<QueueEntryListingResponse> {
    const queue = await this.access.findOwnQueue(userId, queueUuid);
    const { entries, total } = await this.reads.entryPage(userId, queue.id, input);

    return queueEntryListingResponse(await this.presenter.present(entries), {
      page: input.page,
      perPage: input.perPage,
      total,
      totalPages: Math.ceil(total / input.perPage),
    });
  }

  /**
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @returns {Promise<QueueIssueIdsResponse>} The whole membership, in queue order.
   * @throws {NotFoundException} `NOT_FOUND` for a missing or another user's queue.
   */
  async ids(userId: number, queueUuid: string): Promise<QueueIssueIdsResponse> {
    const queue = await this.access.findOwnQueue(userId, queueUuid);

    return queueIssueIdsResponse(await this.reads.issueUuids(userId, queue.id));
  }

  /**
   * Appends an issue to the queue.
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @param {string} issueUuid - The issue's public id.
   * @returns {Promise<QueueEntryResponse>} The new entry.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429).
   * @throws {NotFoundException} `NOT_FOUND` for the queue or the issue.
   * @throws {ConflictException} `QUEUE_ENTRY_ALREADY_EXISTS` or `QUEUE_ENTRIES_LIMIT_REACHED`.
   */
  async add(userId: number, queueUuid: string, issueUuid: string): Promise<QueueEntryResponse> {
    consumeQueueWrite(this.limiter, userId);

    const outcome = await this.writer.add(userId, queueUuid, issueUuid);

    if (outcome.kind !== 'added') {
      throw outcome.kind === 'limit' ? queueEntriesLimitReached() : queueEntryAlreadyExists();
    }

    const record = await this.reads.entry(userId, outcome.entry.queueId, outcome.entry.issueId);

    // The issue was deleted between the commit and this read.
    if (record === null) throw issueNotFound();

    const [entry] = await this.presenter.present([record]);

    return entry;
  }

  /**
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @param {string} issueUuid - The issue's public id.
   * @returns {Promise<Record<string, never>>} `{}`.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429).
   * @throws {NotFoundException} `NOT_FOUND` for the queue or the issue.
   * @throws {ConflictException} `QUEUE_ENTRY_NOT_FOUND`.
   */
  async remove(userId: number, queueUuid: string, issueUuid: string): Promise<Record<string, never>> {
    consumeQueueWrite(this.limiter, userId);

    const outcome = await this.writer.remove(userId, queueUuid, issueUuid);

    if (outcome.kind === 'not_in_queue') throw queueEntryNotFound();

    return {};
  }

  /**
   * Rewrites the queue's order, all or nothing.
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @param {string[]} issueUuids - The complete membership in its new order, lowercased.
   * @returns {Promise<QueueIssueIdsResponse>} The order, echoed.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429).
   * @throws {NotFoundException} `NOT_FOUND` for a missing or another user's queue.
   * @throws {ConflictException} `QUEUE_REORDER_STALE`.
   */
  async reorder(userId: number, queueUuid: string, issueUuids: string[]): Promise<QueueIssueIdsResponse> {
    consumeQueueWrite(this.limiter, userId);

    const outcome = await this.writer.reorder(userId, queueUuid, issueUuids);

    if (outcome.kind === 'stale') throw queueReorderStale();

    return queueIssueIdsResponse(issueUuids);
  }
}
