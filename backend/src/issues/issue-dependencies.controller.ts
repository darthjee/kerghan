import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import type { AccessTokenPayload } from '../core/access-token-payload.js';
import { CacheClass } from '../core/cache-class.js';
import { CachePolicy } from '../core/cache-policy.decorator.js';
import { CurrentUser } from '../core/current-user.decorator.js';
import { uuidParamPipe } from '../core/uuid-param.pipe.js';
import { BlockedByAddDto, toBlockedByAddInput } from './dto/blocked-by-add.dto.js';
import { BlockedByRemoveDto, toBlockedByRemoveInput } from './dto/blocked-by-remove.dto.js';
import { IssueDependenciesService } from './issue-dependencies.service.js';
import type { BlockedByListResponse, BlockedByWriteResponse, BlockingListResponse } from './types/issues-api.types.js';

/**
 * The "blocked by" dependency routes (`docs/agents/backend/routes/issues/dependencies.md`) — thin: each
 * validates through its DTO, makes one `IssueDependenciesService` call and answers with its
 * result. Every route is `POST`, behind the global `JwtGuard` and `OriginGuard`, scoped to the
 * caller from `@CurrentUser()`, cache class `user-scoped`, and never warmed by Navi. Both path ids
 * must be uuids; `:issueId` is always the **blocked** issue.
 */
@Controller()
@CachePolicy(CacheClass.UserScoped)
export class IssueDependenciesController {
  /**
   * @param {IssueDependenciesService} dependencies - The dependency business logic.
   */
  constructor(private readonly dependencies: IssueDependenciesService) {}

  /**
   * `POST /projects/:projectId/issues/:issueId/blocked-by.json`. Every issue that blocks `:issueId`.
   * @param {string} projectId - The project's public id.
   * @param {string} issueId - The blocked issue's public id.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<BlockedByListResponse>} `{ blockedBy }`.
   */
  @Post('projects/:projectId/issues/:issueId/blocked-by.json')
  @HttpCode(HttpStatus.OK)
  blockedBy(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @Param('issueId', uuidParamPipe()) issueId: string,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<BlockedByListResponse> {
    return this.dependencies.listBlockedBy(user.sub, projectId, issueId);
  }

  /**
   * `POST /projects/:projectId/issues/:issueId/blocking.json`. Every issue `:issueId` blocks (read-only).
   * @param {string} projectId - The project's public id.
   * @param {string} issueId - The blocking issue's public id.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<BlockingListResponse>} `{ blocking }`.
   */
  @Post('projects/:projectId/issues/:issueId/blocking.json')
  @HttpCode(HttpStatus.OK)
  blocking(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @Param('issueId', uuidParamPipe()) issueId: string,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<BlockingListResponse> {
    return this.dependencies.listBlocking(user.sub, projectId, issueId);
  }

  /**
   * `POST /projects/:projectId/issues/:issueId/blocked-by/add.json`. Adds a "blocked by" edge.
   * @param {string} projectId - The project's public id.
   * @param {string} issueId - The blocked issue's public id.
   * @param {BlockedByAddDto} dto - The other issue's public uuid.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<BlockedByWriteResponse>} The refreshed list plus `blockedByCount`.
   */
  @Post('projects/:projectId/issues/:issueId/blocked-by/add.json')
  @HttpCode(HttpStatus.OK)
  add(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @Param('issueId', uuidParamPipe()) issueId: string,
    @Body() dto: BlockedByAddDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<BlockedByWriteResponse> {
    return this.dependencies.add(user.sub, projectId, issueId, toBlockedByAddInput(dto));
  }

  /**
   * `POST /projects/:projectId/issues/:issueId/blocked-by/remove.json`. Removes a "blocked by" edge.
   * @param {string} projectId - The project's public id.
   * @param {string} issueId - The blocked issue's public id.
   * @param {BlockedByRemoveDto} dto - The other issue's public uuid.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<BlockedByWriteResponse>} The refreshed list plus `blockedByCount`.
   */
  @Post('projects/:projectId/issues/:issueId/blocked-by/remove.json')
  @HttpCode(HttpStatus.OK)
  remove(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @Param('issueId', uuidParamPipe()) issueId: string,
    @Body() dto: BlockedByRemoveDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<BlockedByWriteResponse> {
    return this.dependencies.remove(user.sub, projectId, issueId, toBlockedByRemoveInput(dto));
  }
}
