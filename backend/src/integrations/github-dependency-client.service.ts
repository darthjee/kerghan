import { Injectable } from '@nestjs/common';
import type { BlockedByResult, DependencyWriteResult, GithubIssueRepo } from './github/github-issue-results.js';
import type { UnavailableReason } from './github/github-repo-results.js';
import { apiHeaders, GITHUB_API_URL, GithubClientError, send } from './github-client.service.js';
import { addBlockedByBody, blockedByItemPath, blockedByListPath, blockedByPath } from './github-dependency-request.js';
import {
  classifyDependencyResponse,
  DEPENDENCY_LIST_MAX_BYTES,
  DEPENDENCY_WRITE_MAX_BYTES,
  parseBlockingIds,
  parseJsonArrayBody,
} from './github-dependency-response.js';
import { rateLimitFields } from './github-http.js';
import type { RepoCall } from './github-repo-client.service.js';
import { unexpected } from './github-repo-response.js';
import type { Secret } from './secret.js';
import { Clock } from '../core/clock.js';

/** One dependency call: what is sent and how a success is read. */
interface DependencyRequest<T> {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  headers: Record<string, string>;
  body?: string;
  maxBodyBytes: number;
  onOk: (body: string | null) => T;
}

/**
 * The fixed "blocked by" dependency operations (`docs/agents/modules/issues/sync.md#dependencies`):
 * one `GET` and two writes, both scoped to the **blocked** issue's repository and number. Internal
 * to the Integrations module (never exported): only `IntegrationsGithubService` and
 * `IntegrationsGithubIssueWriter` call it. No redirect is ever followed: a `3xx` answers
 * `unavailable{redirect}`.
 */
@Injectable()
export class GithubDependencyClientService {
  /**
   * @param {Clock} clock - The time source, for `now + Retry-After`.
   */
  constructor(private readonly clock: Clock) {}

  /**
   * `GET /repos/{owner}/{name}/issues/{number}/dependencies/blocked_by?per_page=100`.
   * @param {Secret<string>} token - The credential.
   * @param {GithubIssueRepo} repo - The blocked issue's repository.
   * @param {number} number - The blocked issue's number.
   * @returns {Promise<RepoCall<BlockedByResult>>} The typed result.
   */
  getBlockedBy(token: Secret<string>, repo: GithubIssueRepo, number: number): Promise<RepoCall<BlockedByResult>> {
    return this.#call<BlockedByResult>({
      method: 'GET',
      path: blockedByListPath(repo, number),
      headers: apiHeaders(`Bearer ${token.reveal()}`),
      maxBodyBytes: DEPENDENCY_LIST_MAX_BYTES,
      onOk: (body) => {
        const ids = parseBlockingIds(parseJsonArrayBody(body));

        return ids === null ? unexpected() : { kind: 'ok', blockingIds: ids };
      },
    });
  }

  /**
   * `POST /repos/{owner}/{name}/issues/{number}/dependencies/blocked_by` with `{ issue_id }`.
   * @param {Secret<string>} token - The credential.
   * @param {GithubIssueRepo} repo - The blocked issue's repository.
   * @param {number} number - The blocked issue's number.
   * @param {number} blockingGithubIssueId - The blocking issue's global id.
   * @returns {Promise<RepoCall<DependencyWriteResult>>} The typed result.
   */
  addBlockedBy(token: Secret<string>, repo: GithubIssueRepo, number: number, blockingGithubIssueId: number): Promise<RepoCall<DependencyWriteResult>> {
    return this.#call<DependencyWriteResult>({
      method: 'POST',
      path: blockedByPath(repo, number),
      headers: { ...apiHeaders(`Bearer ${token.reveal()}`), 'Content-Type': 'application/json' },
      body: JSON.stringify(addBlockedByBody(blockingGithubIssueId)),
      maxBodyBytes: DEPENDENCY_WRITE_MAX_BYTES,
      onOk: () => ({ kind: 'ok' }),
    });
  }

  /**
   * `DELETE /repos/{owner}/{name}/issues/{number}/dependencies/blocked_by/{issue_id}`. A `404` is
   * not special-cased here: the caller (the issues sync service) treats it as success.
   * @param {Secret<string>} token - The credential.
   * @param {GithubIssueRepo} repo - The blocked issue's repository.
   * @param {number} number - The blocked issue's number.
   * @param {number} blockingGithubIssueId - The blocking issue's global id.
   * @returns {Promise<RepoCall<DependencyWriteResult>>} The typed result.
   */
  removeBlockedBy(token: Secret<string>, repo: GithubIssueRepo, number: number, blockingGithubIssueId: number): Promise<RepoCall<DependencyWriteResult>> {
    return this.#call<DependencyWriteResult>({
      method: 'DELETE',
      path: blockedByItemPath(repo, number, blockingGithubIssueId),
      headers: apiHeaders(`Bearer ${token.reveal()}`),
      maxBodyBytes: DEPENDENCY_WRITE_MAX_BYTES,
      onOk: () => ({ kind: 'ok' }),
    });
  }

  /**
   * Sends one dependency request and classifies the answer; no redirect is followed.
   * @param {DependencyRequest<T>} request - The request.
   * @returns {Promise<RepoCall<T>>} The typed result, the rate-limit headers and the status.
   */
  async #call<T extends BlockedByResult | DependencyWriteResult>(request: DependencyRequest<T>): Promise<RepoCall<T>> {
    try {
      const init: RequestInit = { method: request.method, headers: request.headers };

      if (request.body !== undefined) {
        init.body = request.body;
      }

      const { response, body } = await send(`${GITHUB_API_URL}${request.path}`, init, request.maxBodyBytes, { redirect: 'manual' });
      const rateLimit = rateLimitFields(response.headers);
      const classified = classifyDependencyResponse(response.status, rateLimit, this.clock);

      return { result: (classified ?? request.onOk(body)) as T, rateLimit, status: response.status };
    } catch (error) {
      return { result: { kind: 'unavailable', reason: clientErrorReason(error) } as T, rateLimit: null, status: null };
    }
  }
}

/**
 * The `unavailable` reason of a failure without an HTTP answer.
 * @param {unknown} error - What `send` threw.
 * @returns {UnavailableReason} `timeout` / `network_error`.
 */
function clientErrorReason(error: unknown): UnavailableReason {
  if (error instanceof GithubClientError) {
    return error.reason;
  }

  throw error;
}
