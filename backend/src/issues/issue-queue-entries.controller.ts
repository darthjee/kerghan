import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import type { AccessTokenPayload } from '../core/access-token-payload.js';
import { CacheClass } from '../core/cache-class.js';
import { CachePolicy } from '../core/cache-policy.decorator.js';
import { CurrentUser } from '../core/current-user.decorator.js';
import { uuidParamPipe } from '../core/uuid-param.pipe.js';
import { ListQueueEntriesDto, toListQueueEntriesInput } from './dto/list-queue-entries.dto.js';
import { QueueEntryDto } from './dto/queue-entry.dto.js';
import { ReorderQueueDto, toReorderIssueIds } from './dto/reorder-queue.dto.js';
import { IssueQueueEntriesService } from './issue-queue-entries.service.js';
import type { QueueEntryListingResponse, QueueEntryResponse, QueueIssueIdsResponse } from './issue-queue-response.js';

/**
 * Queue entry routes (`docs/agents/specs/issue-queues/api.md#routes`), thin: each validates through its DTO,
 * makes one `IssueQueueEntriesService` call and answers with its result. Every route is `POST`,
 * behind the global `JwtGuard` and `OriginGuard` (no `@Public()`, no `@AdminOnly()`), scoped to
 * the caller from `@CurrentUser()`, cache class `user-scoped`, and never warmed by Navi. The
 * `:queueId` path id must be a uuid.
 */
@Controller()
@CachePolicy(CacheClass.UserScoped)
export class IssueQueueEntriesController {
  /**
   * @param {IssueQueueEntriesService} entries - The business logic.
   */
  constructor(private readonly entries: IssueQueueEntriesService) {}

  /**
   * `POST /queues/:queueId/entries.json`. One page of the queue's entries, by position.
   * @param {string} queueId - The queue's public id.
   * @param {ListQueueEntriesDto} dto - Page and perPage.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<QueueEntryListingResponse>} `{ entries, pagination }`.
   */
  @Post('queues/:queueId/entries.json')
  @HttpCode(HttpStatus.OK)
  list(
    @Param('queueId', uuidParamPipe()) queueId: string,
    @Body() dto: ListQueueEntriesDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<QueueEntryListingResponse> {
    return this.entries.list(user.sub, queueId, toListQueueEntriesInput(dto));
  }

  /**
   * `POST /queues/:queueId/entries/ids.json`. Every issue id of the queue, in queue order.
   * @param {string} queueId - The queue's public id.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<QueueIssueIdsResponse>} `{ issueIds }`.
   */
  @Post('queues/:queueId/entries/ids.json')
  @HttpCode(HttpStatus.OK)
  ids(
    @Param('queueId', uuidParamPipe()) queueId: string,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<QueueIssueIdsResponse> {
    return this.entries.ids(user.sub, queueId);
  }

  /**
   * `POST /queues/:queueId/entries/add.json`. Appends an issue to the queue.
   * @param {string} queueId - The queue's public id.
   * @param {QueueEntryDto} dto - The issue.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<QueueEntryResponse>} The new entry (`201`).
   */
  @Post('queues/:queueId/entries/add.json')
  @HttpCode(HttpStatus.CREATED)
  add(
    @Param('queueId', uuidParamPipe()) queueId: string,
    @Body() dto: QueueEntryDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<QueueEntryResponse> {
    return this.entries.add(user.sub, queueId, dto.issueId);
  }

  /**
   * `POST /queues/:queueId/entries/remove.json`. Removes an issue from the queue.
   * @param {string} queueId - The queue's public id.
   * @param {QueueEntryDto} dto - The issue.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<Record<string, never>>} `{}`.
   */
  @Post('queues/:queueId/entries/remove.json')
  @HttpCode(HttpStatus.OK)
  remove(
    @Param('queueId', uuidParamPipe()) queueId: string,
    @Body() dto: QueueEntryDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<Record<string, never>> {
    return this.entries.remove(user.sub, queueId, dto.issueId);
  }

  /**
   * `POST /queues/:queueId/entries/reorder.json`. Rewrites the queue's order.
   * @param {string} queueId - The queue's public id.
   * @param {ReorderQueueDto} dto - The complete membership in its new order.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<QueueIssueIdsResponse>} `{ issueIds }`.
   */
  @Post('queues/:queueId/entries/reorder.json')
  @HttpCode(HttpStatus.OK)
  reorder(
    @Param('queueId', uuidParamPipe()) queueId: string,
    @Body() dto: ReorderQueueDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<QueueIssueIdsResponse> {
    return this.entries.reorder(user.sub, queueId, toReorderIssueIds(dto));
  }
}
