import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type { AccessTokenPayload } from '../core/access-token-payload.js';
import { CacheClass } from '../core/cache-class.js';
import { CachePolicy } from '../core/cache-policy.decorator.js';
import { CurrentUser } from '../core/current-user.decorator.js';
import { SearchIssuesDto, toSearchIssuesInput } from './dto/search-issues.dto.js';
import { IssueSearchService } from './issue-search.service.js';
import type { IssueSearchResponse } from './types/issues-api.types.js';

/**
 * The cross-project issue search route (`docs/agents/backend/routes/issues/issues.md`), the one
 * issue route not nested under a project — thin: it validates through its DTO and makes one
 * `IssueSearchService` call. Behind the global `JwtGuard` and `OriginGuard`, scoped to the caller
 * from `@CurrentUser()`, cache class `user-scoped`, never warmed by Navi, and not rate limited.
 */
@Controller()
@CachePolicy(CacheClass.UserScoped)
export class IssueSearchController {
  /**
   * @param {IssueSearchService} issueSearch - The search logic.
   */
  constructor(private readonly issueSearch: IssueSearchService) {}

  /**
   * `POST /issues/search.json`. One page of the caller's issues matching a title, across projects.
   * @param {SearchIssuesDto} dto - Page, perPage and search.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<IssueSearchResponse>} `{ issues, pagination }`.
   */
  @Post('issues/search.json')
  @HttpCode(HttpStatus.OK)
  search(
    @Body() dto: SearchIssuesDto,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<IssueSearchResponse> {
    return this.issueSearch.search(user.sub, toSearchIssuesInput(dto));
  }
}
