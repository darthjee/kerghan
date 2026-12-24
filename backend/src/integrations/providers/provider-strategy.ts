import type { RepoPageResult } from '../github/github-repo-results.js';
import type { IntegrationProvider } from '../integration-enums.js';

/**
 * DI token holding every registered provider strategy, in registry order
 * (see `ProviderRegistry`).
 */
export const PROVIDER_STRATEGIES = Symbol('PROVIDER_STRATEGIES');

/**
 * The extension point every provider implements (see issue #737's
 * "Provider ↔ Integration relationship"): what the generic Repositories
 * code needs to list a provider's repositories, without knowing which
 * remote system actually backs the call. Scoped to today's needs only
 * (`'github'` is the only registered strategy); a future provider
 * (GitLab, etc.) would implement the same interface.
 */
export interface ProviderStrategy {
  readonly provider: IntegrationProvider;

  /**
   * One page of an integration's repositories.
   * @param userId - The owner's id.
   * @param integrationId - The internal `integrations.id`.
   * @param page - The 1-based page number.
   * @param etag - The stored ETag, sent as `If-None-Match`.
   * @returns The typed page.
   */
  listRepositories(userId: number, integrationId: number, page: number, etag?: string | null): Promise<RepoPageResult>;

  /**
   * One page of a handle's own repositories.
   * @param userId - The owner's id.
   * @param integrationId - The integration to authenticate with, or `null`.
   * @param handle - The handle, as the provider identifies an account.
   * @param page - The 1-based page number.
   * @param etag - The stored ETag, sent as `If-None-Match`.
   * @returns The typed page.
   */
  listHandleRepositories(
    userId: number,
    integrationId: number | null,
    handle: string,
    page: number,
    etag?: string | null,
  ): Promise<RepoPageResult>;
}
