import { Injectable } from '@nestjs/common';
import { Clock } from '../../core/clock.js';
import { GithubAuthenticatedRunner } from '../github-authenticated-runner.js';
import { GithubDependencyClientService } from '../github-dependency-client.service.js';
import { ISSUE_READ_PERMISSIONS, REPO_LISTING_PERMISSIONS } from '../github-installation-permissions.js';
import { GithubIssueClientService } from '../github-issue-client.service.js';
import { GithubIssueListClientService } from '../github-issue-list-client.service.js';
import { GithubRepoClientService, type RepoCall } from '../github-repo-client.service.js';
import { GithubSubIssueClientService } from '../github-sub-issue-client.service.js';
import { GithubUnauthenticatedBudget, type UnauthenticatedPurpose } from '../github-unauthenticated-budget.js';
import { integrationRef as toRef } from '../integration-response.js';
import { IntegrationStoreService } from '../integration-store.service.js';
import type { Secret } from '../secret.js';
import type {
  BlockedByResult,
  GithubIssueRepo,
  IssueProbeResult,
  IssueResult,
  OpenIssuePageResult,
  ParentIssueResult,
} from './github-issue-results.js';
import type { IntegrationRef, RepoPageResult, RepoResult } from './github-repo-results.js';

/** A repo call made with a credential, or with none (`null`). */
type Call<T> = (token: Secret<string> | null) => Promise<RepoCall<T>>;

/** The repo result union an operation answers. */
type AnyRepoResult = RepoPageResult | RepoResult;

/**
 * The Integrations module's only cross-module surface for GitHub reads (see
 * `docs/agents/modules/integrations/github-service.md#exported-service`): fixed,
 * `GET`-only operations with typed, normalised results. Credentials,
 * minted installation tokens, `secret_iv` values and GitHub bodies never
 * leave the module; logs carry safe fields only (integration id, operation,
 * HTTP status, result kind).
 *
 * Every authenticated call loads its integration with `WHERE id = ? AND
 * user_id = ?`; a missing, foreign or non-usable one answers
 * `integration_unusable` without a GitHub call. `integrationId: null` is an
 * unauthenticated call (repo operations only), gated by the process-wide
 * budget tracker. `getBlockedBy` and `getParentIssue` are `GET`s, so they are
 * minted with the issue read set, like `getIssue`. The writes, `updateIssue` and the dependency
 * and sub-issue add/remove, live on `IntegrationsGithubIssueWriter`.
 */
@Injectable()
export class IntegrationsGithubService {
  /**
   * @param {IntegrationStoreService} store - Owner-scoped persistence.
   * @param {GithubAuthenticatedRunner} runner - The shared authenticated path.
   * @param {GithubRepoClientService} client - The repo HTTP client.
   * @param {GithubIssueClientService} issueClient - The issue HTTP client.
   * @param {GithubDependencyClientService} dependencyClient - The "blocked by" dependency HTTP client.
   * @param {GithubSubIssueClientService} subIssueClient - The sub-issue HTTP client.
   * @param {GithubUnauthenticatedBudget} budget - The unauthenticated budget tracker.
   * @param {Clock} clock - The time source.
   * @param {GithubIssueListClientService} listClient - The open-issue listing HTTP client.
   */
  constructor(
    private readonly store: IntegrationStoreService,
    private readonly runner: GithubAuthenticatedRunner,
    private readonly client: GithubRepoClientService,
    private readonly issueClient: GithubIssueClientService,
    private readonly dependencyClient: GithubDependencyClientService,
    private readonly subIssueClient: GithubSubIssueClientService,
    private readonly budget: GithubUnauthenticatedBudget,
    private readonly clock: Clock,
    private readonly listClient: GithubIssueListClientService,
  ) {}

  /**
   * Lists the user's usable integrations (reported `active`, type enabled), oldest first.
   * @param {number} userId - The owner's id.
   * @returns {Promise<IntegrationRef[]>} The usable integrations.
   */
  async listUsableIntegrations(userId: number): Promise<IntegrationRef[]> {
    const now = this.clock.now();

    return (await this.store.listOwnedOldestFirst(userId)).filter((row) => this.runner.unusableReason(row, now) === null).map(toRef);
  }

  /**
   * Lists every integration of the user, usable or not, oldest first (same fields as above).
   * @param {number} userId - The owner's id.
   * @returns {Promise<IntegrationRef[]>} The user's integrations.
   */
  async listIntegrations(userId: number): Promise<IntegrationRef[]> {
    return (await this.store.listOwnedOldestFirst(userId)).map(toRef);
  }

  /**
   * One page of an integration's repositories: `GET /user/repos` for `pat` /
   * `oauth_app`, `GET /installation/repositories` for `github_app`.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {number} page - The 1-based page number.
   * @param {string | null} [etag] - The stored ETag, sent as `If-None-Match`.
   * @returns {Promise<RepoPageResult>} The typed page.
   */
  listRepositories(userId: number, integrationId: number, page: number, etag?: string | null): Promise<RepoPageResult> {
    return this.runner.run<RepoPageResult>(userId, integrationId, 'list_repositories', REPO_LISTING_PERMISSIONS, (token, type) => (
      type === 'github_app'
        ? this.client.listInstallationRepos(token, page, etag)
        : this.client.listUserRepos(token, page, etag)
    ));
  }

  /**
   * One page of a handle's own repositories (`GET /users/{handle}/repos?type=owner`).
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
    return this.#route<RepoPageResult>(userId, integrationId, 'list_handle_repositories', 'sync', (token) =>
      this.client.listHandleRepos(token, handle, page, etag));
  }

  /**
   * One repository by id (`GET /repositories/{githubId}`), for Add's re-check.
   * @param {number} userId - The owner's id.
   * @param {number | null} integrationId - The integration to authenticate with, or `null`.
   * @param {number} githubId - The repository id.
   * @returns {Promise<RepoResult>} The typed repo.
   */
  getRepository(userId: number, integrationId: number | null, githubId: number): Promise<RepoResult> {
    return this.#route<RepoResult>(userId, integrationId, 'get_repository', 'add', (token) =>
      this.client.getRepositoryById(token, githubId));
  }

  /**
   * One issue (`GET /repos/{owner}/{name}/issues/{number}`), with an ETag for a conditional read.
   * A rename redirect is followed once inside the adapter and reported as `renamedTo`.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The repository row's id and names.
   * @param {number} number - The issue number.
   * @param {string | null} [etag] - The stored ETag, sent as `If-None-Match`.
   * @returns {Promise<IssueResult>} The typed issue.
   */
  getIssue(
    userId: number,
    integrationId: number,
    repo: GithubIssueRepo,
    number: number,
    etag?: string | null,
  ): Promise<IssueResult> {
    return this.runner.run<IssueResult>(userId, integrationId, 'get_issue', ISSUE_READ_PERMISSIONS, (token) =>
      this.issueClient.getIssue(token, repo, number, etag));
  }

  /**
   * Every issue that blocks `number`
   * (`GET /repos/{owner}/{name}/issues/{number}/dependencies/blocked_by`). Used only to reconcile
   * GitHub's current blockers against local rows; the reverse ("blocking") direction is never
   * fetched (`sync.md#github-service-operations-integrations-module`).
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The blocked issue's repository.
   * @param {number} number - The blocked issue's number.
   * @returns {Promise<BlockedByResult>} The typed result.
   */
  getBlockedBy(userId: number, integrationId: number, repo: GithubIssueRepo, number: number): Promise<BlockedByResult> {
    return this.runner.run<BlockedByResult>(userId, integrationId, 'get_blocked_by', ISSUE_READ_PERMISSIONS, (token) =>
      this.dependencyClient.getBlockedBy(token, repo, number));
  }

  /**
   * The parent of a sub-issue (`GET /repos/{owner}/{name}/issues/{number}/parent`). `not_found`
   * means it has none. The sub-issues of an issue are never listed: that is a local query.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The sub-issue's repository.
   * @param {number} number - The sub-issue's number.
   * @returns {Promise<ParentIssueResult>} The typed result.
   */
  getParentIssue(userId: number, integrationId: number, repo: GithubIssueRepo, number: number): Promise<ParentIssueResult> {
    return this.runner.run<ParentIssueResult>(userId, integrationId, 'get_parent_issue', ISSUE_READ_PERMISSIONS, (token) =>
      this.subIssueClient.getParentIssue(token, repo, number));
  }

  /**
   * Whether the integration can read a repository's issues (`GET /repos/{owner}/{name}/issues?per_page=1`).
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The repository row's id and names.
   * @returns {Promise<IssueProbeResult>} The typed probe.
   */
  probeIssues(userId: number, integrationId: number, repo: GithubIssueRepo): Promise<IssueProbeResult> {
    return this.runner.run<IssueProbeResult>(userId, integrationId, 'probe_issues', ISSUE_READ_PERMISSIONS, (token) =>
      this.issueClient.probeIssues(token, repo));
  }

  /**
   * One page of a repository's open issues, oldest first, pull requests included (flagged).
   * No redirect or response address is followed.
   * @param {number} userId - The owner's id.
   * @param {number} integrationId - The internal `integrations.id`.
   * @param {GithubIssueRepo} repo - The repository row's id and names.
   * @param {number} page - The 1-based page number.
   * @returns {Promise<OpenIssuePageResult>} The typed page.
   */
  listOpenIssues(userId: number, integrationId: number, repo: GithubIssueRepo, page: number): Promise<OpenIssuePageResult> {
    return this.runner.run<OpenIssuePageResult>(userId, integrationId, 'list_open_issues', ISSUE_READ_PERMISSIONS, (token) =>
      this.listClient.listOpenIssues(token, repo, page));
  }

  /**
   * Sends a call authenticated, or unauthenticated when `integrationId` is `null`.
   * @param {number} userId - The owner's id.
   * @param {number | null} integrationId - The integration, or `null`.
   * @param {string} operation - The operation name, for logs.
   * @param {UnauthenticatedPurpose} purpose - The budget threshold for an unauthenticated call.
   * @param {Call<T>} call - The repo call.
   * @returns {Promise<T>} The typed result.
   */
  #route<T extends AnyRepoResult>(
    userId: number,
    integrationId: number | null,
    operation: string,
    purpose: UnauthenticatedPurpose,
    call: Call<T>,
  ): Promise<T> {
    return integrationId === null
      ? this.#unauthenticated(operation, purpose, call)
      : this.runner.run<T>(userId, integrationId, operation, REPO_LISTING_PERMISSIONS, (token) => call(token));
  }

  /**
   * An unauthenticated call: refused under the purpose's threshold, else sent
   * without `Authorization`; its rate-limit headers are recorded.
   * @param {string} operation - The operation name, for logs.
   * @param {UnauthenticatedPurpose} purpose - `sync` or `add`.
   * @param {Call<T>} call - The repo call.
   * @returns {Promise<T>} The typed result.
   */
  async #unauthenticated<T extends AnyRepoResult>(operation: string, purpose: UnauthenticatedPurpose, call: Call<T>): Promise<T> {
    const grant = this.budget.tryAcquire(purpose);

    if (!grant.ok) {
      return { kind: 'rate_limited', resetAt: grant.resetAt } as T;
    }

    const answer = await call(null);

    if (answer.rateLimit !== null) {
      this.budget.record(answer.rateLimit);
    }

    this.runner.log(null, operation, answer.status, answer.result);

    return answer.result;
  }
}
