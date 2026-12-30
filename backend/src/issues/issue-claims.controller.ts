import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import type { AccessTokenPayload } from '../core/access-token-payload.js';
import { CacheClass } from '../core/cache-class.js';
import { CachePolicy } from '../core/cache-policy.decorator.js';
import { CurrentUser } from '../core/current-user.decorator.js';
import { uuidParamPipe } from '../core/uuid-param.pipe.js';
import { ReleaseClaimDto, toReleaseClaimInput } from './dto/release-claim.dto.js';
import { RenewClaimDto, toRenewClaimInput } from './dto/renew-claim.dto.js';
import { IssueClaimsService } from './issue-claims.service.js';
import type { IssueResponse } from './issue-response.js';
import type { RenewClaimResponse } from './types/issues-api.types.js';

/**
 * The claim release and renewal routes (`docs/agents/specs/next-workable-issue/next-issue.md#claims`)
 * — thin: each validates, makes one `IssueClaimsService` call and answers with its result. Every
 * route is `POST`, behind the global `JwtGuard` and `OriginGuard`, scoped to the caller from
 * `@CurrentUser()`, cache class `user-scoped`, and never warmed by Navi.
 */
@Controller()
@CachePolicy(CacheClass.UserScoped)
export class IssueClaimsController {
  /**
   * @param {IssueClaimsService} claims - The release and renewal logic.
   */
  constructor(private readonly claims: IssueClaimsService) {}

  /**
   * `POST /projects/:projectId/issues/:issueId/release.json`. Ends the issue's claim.
   * @param {string} projectId - The project's public id.
   * @param {string} issueId - The issue's public id.
   * @param {ReleaseClaimDto} dto - The optional claim id.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<IssueResponse>} The issue object.
   */
  @Post('projects/:projectId/issues/:issueId/release.json')
  @HttpCode(HttpStatus.OK)
  release(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @Param('issueId', uuidParamPipe()) issueId: string,
    @Body() dto: ReleaseClaimDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<IssueResponse> {
    return this.claims.release(user.sub, projectId, issueId, toReleaseClaimInput(dto));
  }

  /**
   * `POST /projects/:projectId/issues/:issueId/claim/renew.json`. Extends the issue's claim.
   * @param {string} projectId - The project's public id.
   * @param {string} issueId - The issue's public id.
   * @param {RenewClaimDto} dto - The claim id and the lease.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<RenewClaimResponse>} `{ claim }`.
   */
  @Post('projects/:projectId/issues/:issueId/claim/renew.json')
  @HttpCode(HttpStatus.OK)
  renew(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @Param('issueId', uuidParamPipe()) issueId: string,
    @Body() dto: RenewClaimDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<RenewClaimResponse> {
    return this.claims.renew(user.sub, projectId, issueId, toRenewClaimInput(dto));
  }
}
