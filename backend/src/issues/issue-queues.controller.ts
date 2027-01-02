import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import type { AccessTokenPayload } from '../core/access-token-payload.js';
import { CacheClass } from '../core/cache-class.js';
import { CachePolicy } from '../core/cache-policy.decorator.js';
import { CurrentUser } from '../core/current-user.decorator.js';
import { uuidParamPipe } from '../core/uuid-param.pipe.js';
import { ListQueuesDto, toListQueuesInput } from './dto/list-queues.dto.js';
import { QueueNameDto } from './dto/queue-name.dto.js';
import type { QueueListingResponse, QueueResponse } from './issue-queue-response.js';
import { IssueQueuesService } from './issue-queues.service.js';

/**
 * Queue routes (`docs/agents/specs/issue-queues/api.md#routes`), thin: each validates through its DTO,
 * makes one `IssueQueuesService` call and answers with its result. Every route is `POST`,
 * behind the global `JwtGuard` and `OriginGuard` (no `@Public()`, no `@AdminOnly()`), scoped to
 * the caller from `@CurrentUser()`, cache class `user-scoped`, and never warmed by Navi. The
 * `:queueId` path id must be a uuid.
 */
@Controller()
@CachePolicy(CacheClass.UserScoped)
export class IssueQueuesController {
  /**
   * @param {IssueQueuesService} queues - The business logic.
   */
  constructor(private readonly queues: IssueQueuesService) {}

  /**
   * `POST /queues/mine.json`. One page of the caller's queues, ordered by name.
   * @param {ListQueuesDto} dto - Page, perPage and issueId.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<QueueListingResponse>} `{ queues, pagination }`.
   */
  @Post('queues/mine.json')
  @HttpCode(HttpStatus.OK)
  mine(
    @Body() dto: ListQueuesDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<QueueListingResponse> {
    return this.queues.list(user.sub, toListQueuesInput(dto));
  }

  /**
   * `POST /queues/create.json`. Creates an empty queue.
   * @param {QueueNameDto} dto - The queue's name.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<QueueResponse>} The new queue (`201`).
   */
  @Post('queues/create.json')
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: QueueNameDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<QueueResponse> {
    return this.queues.create(user.sub, dto.name);
  }

  /**
   * `POST /queues/:queueId/show.json`. One of the caller's queues.
   * @param {string} queueId - The queue's public id.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<QueueResponse>} The queue.
   */
  @Post('queues/:queueId/show.json')
  @HttpCode(HttpStatus.OK)
  show(
    @Param('queueId', uuidParamPipe()) queueId: string,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<QueueResponse> {
    return this.queues.show(user.sub, queueId);
  }

  /**
   * `POST /queues/:queueId/edit.json`. Renames a queue.
   * @param {string} queueId - The queue's public id.
   * @param {QueueNameDto} dto - The new name.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<QueueResponse>} The queue.
   */
  @Post('queues/:queueId/edit.json')
  @HttpCode(HttpStatus.OK)
  edit(
    @Param('queueId', uuidParamPipe()) queueId: string,
    @Body() dto: QueueNameDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<QueueResponse> {
    return this.queues.rename(user.sub, queueId, dto.name);
  }

  /**
   * `POST /queues/:queueId/delete.json`. Deletes a queue and its entries.
   * @param {string} queueId - The queue's public id.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<Record<string, never>>} `{}`.
   */
  @Post('queues/:queueId/delete.json')
  @HttpCode(HttpStatus.OK)
  delete(
    @Param('queueId', uuidParamPipe()) queueId: string,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<Record<string, never>> {
    return this.queues.delete(user.sub, queueId);
  }
}
