import { Controller, HttpCode, HttpStatus, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { IssueImportsService } from './issue-imports.service.js';
import type { AccessTokenPayload } from '../core/access-token-payload.js';
import { CacheClass } from '../core/cache-class.js';
import { CachePolicy } from '../core/cache-policy.decorator.js';
import { CurrentUser } from '../core/current-user.decorator.js';
import { uuidParamPipe } from '../core/uuid-param.pipe.js';
import type { ImportResponse, ImportStatusResponse } from './types/issues-api.types.js';

/**
 * The bulk import routes (`docs/agents/backend/routes/issues/github-link.md#bulk-import`) — thin:
 * each makes one `IssueImportsService` call. Both are `POST` with no body, behind the global
 * `JwtGuard` and `OriginGuard`, scoped to the caller, cache class `user-scoped`, never warmed.
 */
@Controller()
@CachePolicy(CacheClass.UserScoped)
export class IssueImportsController {
  /**
   * @param {IssueImportsService} imports - The import's start and state.
   */
  constructor(private readonly imports: IssueImportsService) {}

  /**
   * `POST /projects/:projectId/issues/import-open.json`. Starts an import of the open GitHub issues.
   * @param {string} projectId - The project's public id.
   * @param {AccessTokenPayload} user - The caller.
   * @param {Response} response - Carries the status (`202` started, `200` already running).
   * @returns {Promise<ImportResponse>} `{ import }`.
   */
  @Post('projects/:projectId/issues/import-open.json')
  async start(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @CurrentUser() user: AccessTokenPayload,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ImportResponse> {
    const { status, body } = await this.imports.start(user.sub, projectId);

    response.status(status);

    return body;
  }

  /**
   * `POST /projects/:projectId/issues/import-open/status.json`. The project's import state.
   * @param {string} projectId - The project's public id.
   * @param {AccessTokenPayload} user - The caller.
   * @returns {Promise<ImportStatusResponse>} `{ import }`, `null` when never imported.
   */
  @Post('projects/:projectId/issues/import-open/status.json')
  @HttpCode(HttpStatus.OK)
  status(
    @Param('projectId', uuidParamPipe()) projectId: string,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<ImportStatusResponse> {
    return this.imports.status(user.sub, projectId);
  }
}
