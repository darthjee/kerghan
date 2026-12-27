import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import type { AccessTokenPayload } from '../core/access-token-payload.js';
import { CacheClass } from '../core/cache-class.js';
import { CachePolicy } from '../core/cache-policy.decorator.js';
import { CurrentUser } from '../core/current-user.decorator.js';
import { uuidParamPipe } from '../core/uuid-param.pipe.js';
import { ParentSetDto, toParentSetInput } from './dto/parent-set.dto.js';
import { IssueSubIssuesService } from './issue-sub-issues.service.js';
import type { ParentWriteResponse, SubIssuesResponse } from './types/issues-api.types.js';

/**
 * The parent/sub-issue routes (`docs/agents/specs/next-workable-issue/sub-issues.md#api`) — thin:
 * each validates, makes one `IssueSubIssuesService` call and answers with its result. Every route
 * is `POST`, behind the global `JwtGuard` and `OriginGuard`, scoped to the caller from
 * `@CurrentUser()`, cache class `user-scoped`, and never warmed by Navi.
 */
@Controller()
@CachePolicy(CacheClass.UserScoped)
export class IssueSubIssuesController {
  /**
   * @param {IssueSubIssuesService} subIssues - The parent/sub-issue business logic.
   */
  constructor(private readonly subIssues: IssueSubIssuesService) {}

  /**
   * `POST /projects/:projectId/issues/:issueId/sub-issues.json`. The direct sub-issues.
   * @param {string} projectId - The project's public id.
   * @param {string} issueId - The parent's public id.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<SubIssuesResponse>} `{ subIssues }`.
   */
  @Post('projects/:projectId/issues/:issueId/sub-issues.json')
  @HttpCode(HttpStatus.OK)
  list(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @Param('issueId', uuidParamPipe()) issueId: string,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<SubIssuesResponse> {
    return this.subIssues.list(user.sub, projectId, issueId);
  }

  /**
   * `POST /projects/:projectId/issues/:issueId/parent/set.json`. Gives the issue a parent.
   * @param {string} projectId - The project's public id.
   * @param {string} issueId - The sub-issue's public id.
   * @param {ParentSetDto} dto - The parent's public uuid.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<ParentWriteResponse>} `{ issue }`.
   */
  @Post('projects/:projectId/issues/:issueId/parent/set.json')
  @HttpCode(HttpStatus.OK)
  set(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @Param('issueId', uuidParamPipe()) issueId: string,
    @Body() dto: ParentSetDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<ParentWriteResponse> {
    return this.subIssues.set(user.sub, projectId, issueId, toParentSetInput(dto));
  }

  /**
   * `POST /projects/:projectId/issues/:issueId/parent/remove.json`. Removes the issue's parent.
   * @param {string} projectId - The project's public id.
   * @param {string} issueId - The sub-issue's public id.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<ParentWriteResponse>} `{ issue }`.
   */
  @Post('projects/:projectId/issues/:issueId/parent/remove.json')
  @HttpCode(HttpStatus.OK)
  remove(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @Param('issueId', uuidParamPipe()) issueId: string,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<ParentWriteResponse> {
    return this.subIssues.remove(user.sub, projectId, issueId);
  }
}
