import { Injectable } from '@nestjs/common';
import type { IntegrationProvider } from '../integration-enums.js';
import type { RepoPageResult } from './github-repo-results.js';
import { IntegrationsGithubService } from './integrations-github.service.js';
import type { ProviderStrategy } from '../providers/provider-strategy.js';

/**
 * The `'github'` `ProviderStrategy`: wraps `IntegrationsGithubService`'s
 * repository listing reads for the generic Repositories code, reached only
 * through `ProviderRegistry` (see issue #737's "Provider ↔ Integration
 * relationship"). The only registered strategy today.
 */
@Injectable()
export class GithubStrategy implements ProviderStrategy {
  readonly provider: IntegrationProvider = 'github';

  /**
   * @param {IntegrationsGithubService} github - The module's GitHub read service.
   */
  constructor(private readonly github: IntegrationsGithubService) {}

  /**
   * Delegates to `IntegrationsGithubService#listRepositories`.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {number} page - The 1-based page number.
   * @param {string | null} [etag] - The stored ETag, sent as `If-None-Match`.
   * @returns {Promise<RepoPageResult>} The typed page.
   */
  listRepositories(userId: number, integrationId: number, page: number, etag?: string | null): Promise<RepoPageResult> {
    return this.github.listRepositories(userId, integrationId, page, etag);
  }

  /**
   * Delegates to `IntegrationsGithubService#listHandleRepositories`.
   * @param {number} userId - The owner's id.
   * @param {number | null} integrationId - The integration to authenticate with, or `null`.
   * @param {string} handle - The GitHub handle.
   * @param {number} page - The 1-based page number.
   * @param {string | null} [etag] - The stored ETag, sent as `If-None-Match`.
   * @returns {Promise<RepoPageResult>} The typed page.
   */
  listHandleRepositories(
    userId: number,
    integrationId: number | null,
    handle: string,
    page: number,
    etag?: string | null,
  ): Promise<RepoPageResult> {
    return this.github.listHandleRepositories(userId, integrationId, handle, page, etag);
  }
}
