import { Injectable } from '@nestjs/common';
import type { IssueQueue } from './entities/issue-queue.entity.js';
import { IssueEditRateLimiter } from './issue-edit-rate-limiter.js';
import { queueNameTaken, queueNotFound, queuesLimitReached } from './issue-queue-http-errors.js';
import { IssueQueueReadStore } from './issue-queue-read-store.js';
import { queueListingResponse, queueResponse, type QueueListingResponse, type QueueResponse } from './issue-queue-response.js';
import { consumeQueueWrite } from './issue-queue-write-limit.js';
import { IssueQueueWriter } from './issue-queue-writer.js';
import { IssuesAccess } from './issues-access.js';
import type { ListQueuesInput } from './types/queues-api.types.js';

/**
 * The queue routes' business logic (`docs/agents/specs/issue-queues/api.md`): the one surface of the
 * queue controller. Writes are rate limited before any lookup and their outcomes mapped to HTTP
 * errors; reads write and enqueue nothing. Queue names are never logged.
 */
@Injectable()
export class IssueQueuesService {
  /**
   * @param {IssuesAccess} access - Resolves the caller's own queues and issues.
   * @param {IssueQueueReadStore} reads - The queue and entry reads.
   * @param {IssueQueueWriter} writer - The queue writes.
   * @param {IssueEditRateLimiter} limiter - The per-user issue edit window.
   */
  constructor(
    private readonly access: IssuesAccess,
    private readonly reads: IssueQueueReadStore,
    private readonly writer: IssueQueueWriter,
    private readonly limiter: IssueEditRateLimiter,
  ) {}

  /**
   * One page of the caller's queues, ordered by name.
   * @param {number} userId - The session's user.
   * @param {ListQueuesInput} input - The validated page, page size and optional issue.
   * @returns {Promise<QueueListingResponse>} `{ queues, pagination }`; a page past the end is empty.
   * @throws {NotFoundException} `NOT_FOUND` for an `issueId` that is not the caller's.
   */
  async list(userId: number, input: ListQueuesInput): Promise<QueueListingResponse> {
    const issue = input.issueId === undefined ? undefined : await this.access.findOwnIssue(userId, input.issueId);
    const { queues, total } = await this.reads.page(userId, input);
    const queueIds = queues.map((queue) => queue.id);
    const [counts, holding] = await Promise.all([
      this.reads.entryCounts(queueIds),
      issue === undefined ? undefined : this.reads.queuesHolding(queueIds, issue.id),
    ]);
    const rows = queues.map((queue) => queueResponse(queue, counts.get(queue.id) ?? 0, holding?.has(queue.id)));

    return queueListingResponse(rows, {
      page: input.page,
      perPage: input.perPage,
      total,
      totalPages: Math.ceil(total / input.perPage),
    });
  }

  /**
   * @param {number} userId - The session's user.
   * @param {string} name - The validated, trimmed name.
   * @returns {Promise<QueueResponse>} The new, empty queue.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429).
   * @throws {ConflictException} `QUEUES_LIMIT_REACHED` or `QUEUE_NAME_TAKEN`.
   * @throws {NotFoundException} `NOT_FOUND` when the account was deleted meanwhile.
   */
  async create(userId: number, name: string): Promise<QueueResponse> {
    consumeQueueWrite(this.limiter, userId);

    const outcome = await this.writer.create(userId, name);

    if (outcome.kind === 'created') return queueResponse(outcome.queue, 0);
    if (outcome.kind === 'limit') throw queuesLimitReached();
    if (outcome.kind === 'name_taken') throw queueNameTaken();

    // `no_user`: the account was deleted meanwhile.
    throw queueNotFound();
  }

  /**
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @returns {Promise<QueueResponse>} The queue.
   * @throws {NotFoundException} `NOT_FOUND` for a missing or another user's queue.
   */
  async show(userId: number, queueUuid: string): Promise<QueueResponse> {
    return this.#respond(await this.access.findOwnQueue(userId, queueUuid));
  }

  /**
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @param {string} name - The validated, trimmed name.
   * @returns {Promise<QueueResponse>} The queue, as stored after the rename.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429).
   * @throws {NotFoundException} `NOT_FOUND` for a missing or another user's queue.
   * @throws {ConflictException} `QUEUE_NAME_TAKEN`.
   */
  async rename(userId: number, queueUuid: string, name: string): Promise<QueueResponse> {
    consumeQueueWrite(this.limiter, userId);

    const outcome = await this.writer.rename(userId, queueUuid, name);

    if (outcome.kind === 'name_taken') throw queueNameTaken();

    return this.#respond(outcome.queue);
  }

  /**
   * Deletes the queue and its entries; no issue changes.
   * @param {number} userId - The session's user.
   * @param {string} queueUuid - The queue's public id.
   * @returns {Promise<Record<string, never>>} `{}`.
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429).
   * @throws {NotFoundException} `NOT_FOUND` for a missing or another user's queue.
   */
  async delete(userId: number, queueUuid: string): Promise<Record<string, never>> {
    consumeQueueWrite(this.limiter, userId);
    await this.writer.delete(userId, queueUuid);

    return {};
  }

  /**
   * @param {IssueQueue} queue - A queue of the caller.
   * @returns {Promise<QueueResponse>} The queue with its current `entryCount`.
   */
  async #respond(queue: IssueQueue): Promise<QueueResponse> {
    const counts = await this.reads.entryCounts([queue.id]);

    return queueResponse(queue, counts.get(queue.id) ?? 0);
  }
}
