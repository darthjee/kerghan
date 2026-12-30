import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type { AccessTokenPayload } from '../core/access-token-payload.js';
import { CacheClass } from '../core/cache-class.js';
import { CachePolicy } from '../core/cache-policy.decorator.js';
import { CurrentUser } from '../core/current-user.decorator.js';
import { NextIssueDto, toNextIssueInput } from './dto/next-issue.dto.js';
import { IssueNextService } from './issue-next.service.js';
import type { NextIssueResponse } from './types/issues-api.types.js';

/**
 * The next workable issue route (`docs/agents/specs/next-workable-issue/next-issue.md#route`) — thin:
 * it validates, makes one `IssueNextService` call and answers with its result. It is `POST`, behind
 * the global `JwtGuard` and `OriginGuard`, scoped to the caller from `@CurrentUser()`, cache class
 * `user-scoped`, and never warmed by Navi.
 */
@Controller()
@CachePolicy(CacheClass.UserScoped)
export class IssueNextController {
  /**
   * @param {IssueNextService} nextIssues - The selection and claim logic.
   */
  constructor(private readonly nextIssues: IssueNextService) {}

  /**
   * `POST /issues/next.json`. The next workable issue of a repository.
   * @param {NextIssueDto} dto - The repository, filters and claim.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<NextIssueResponse>} `{ issue, claim, blockedCount, claimedCount }`.
   */
  @Post('issues/next.json')
  @HttpCode(HttpStatus.OK)
  next(@Body() dto: NextIssueDto, @CurrentUser() user: AccessTokenPayload): Promise<NextIssueResponse> {
    return this.nextIssues.next(user.sub, toNextIssueInput(dto));
  }
}
