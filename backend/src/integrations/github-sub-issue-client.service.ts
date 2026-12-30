import { Injectable } from '@nestjs/common';
import type { GithubIssueRepo, ParentIssueResult, SubIssueWriteResult } from './github/github-issue-results.js';
import type { UnavailableReason } from './github/github-repo-results.js';
import { apiHeaders, GITHUB_API_URL, GithubClientError, send } from './github-client.service.js';
import {
  classifyDependencyResponse,
  DEPENDENCY_LIST_MAX_BYTES,
  DEPENDENCY_WRITE_MAX_BYTES,
  parseJsonArrayBody as parseJsonBody,
} from './github-dependency-response.js';
import { rateLimitFields } from './github-http.js';
import type { RepoCall } from './github-repo-client.service.js';
import { isGithubId, unexpected } from './github-repo-response.js';
import { addSubIssuePath, parentIssuePath, removeSubIssuePath, subIssueBody } from './github-sub-issue-request.js';
import type { Secret } from './secret.js';
import { Clock } from '../core/clock.js';

/** One sub-issue call: what is sent and how a success is read. */
interface SubIssueRequest<T> {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  headers: Record<string, string>;
  body?: string;
  maxBodyBytes: number;
  onOk: (body: string | null) => T;
}

/**
 * The fixed sub-issue operations (`docs/agents/modules/integrations/github-service/issues.md#operations`):
 * one `GET` of an issue's parent and two writes addressed to the parent. The answers classify as the
 * dependency ones do. Internal to the Integrations module (never exported). No redirect is ever
 * followed: a `3xx` answers `unavailable{redirect}`.
 */
@Injectable()
export class GithubSubIssueClientService {
  /**
   * @param {Clock} clock - The time source, for `now + Retry-After`.
   */
  constructor(private readonly clock: Clock) {}

  /**
   * `GET /repos/{owner}/{name}/issues/{number}/parent`. A `404` (`not_found`) means no parent.
   * @param {Secret<string>} token - The credential.
   * @param {GithubIssueRepo} repo - The sub-issue's repository.
   * @param {number} number - The sub-issue's number.
   * @returns {Promise<RepoCall<ParentIssueResult>>} The typed result.
   */
  getParentIssue(token: Secret<string>, repo: GithubIssueRepo, number: number): Promise<RepoCall<ParentIssueResult>> {
    return this.#call<ParentIssueResult>({
      method: 'GET',
      path: parentIssuePath(repo, number),
      headers: apiHeaders(`Bearer ${token.reveal()}`),
      maxBodyBytes: DEPENDENCY_LIST_MAX_BYTES,
      onOk: (body) => {
        const parent = parseJsonBody(body) as { id?: unknown } | null;

        return isGithubId(parent?.id) ? { kind: 'ok', parentId: parent.id } : unexpected();
      },
    });
  }

  /**
   * `POST /repos/{owner}/{name}/issues/{number}/sub_issues` with `{ sub_issue_id }`.
   * @param {Secret<string>} token - The credential.
   * @param {GithubIssueRepo} repo - The parent's repository.
   * @param {number} number - The parent's number.
   * @param {number} subIssueGithubId - The sub-issue's global id.
   * @returns {Promise<RepoCall<SubIssueWriteResult>>} The typed result.
   */
  addSubIssue(token: Secret<string>, repo: GithubIssueRepo, number: number, subIssueGithubId: number): Promise<RepoCall<SubIssueWriteResult>> {
    return this.#write('POST', addSubIssuePath(repo, number), token, subIssueGithubId);
  }

  /**
   * `DELETE /repos/{owner}/{name}/issues/{number}/sub_issue` with `{ sub_issue_id }`. A `404` is not
   * special-cased here: the caller treats it as success.
   * @param {Secret<string>} token - The credential.
   * @param {GithubIssueRepo} repo - The parent's repository.
   * @param {number} number - The parent's number.
   * @param {number} subIssueGithubId - The sub-issue's global id.
   * @returns {Promise<RepoCall<SubIssueWriteResult>>} The typed result.
   */
  removeSubIssue(token: Secret<string>, repo: GithubIssueRepo, number: number, subIssueGithubId: number): Promise<RepoCall<SubIssueWriteResult>> {
    return this.#write('DELETE', removeSubIssuePath(repo, number), token, subIssueGithubId);
  }

  /**
   * @param {'POST' | 'DELETE'} method - The method.
   * @param {string} path - The parent's path.
   * @param {Secret<string>} token - The credential.
   * @param {number} subIssueGithubId - The sub-issue's global id.
   * @returns {Promise<RepoCall<SubIssueWriteResult>>} The typed result.
   */
  #write(method: 'POST' | 'DELETE', path: string, token: Secret<string>, subIssueGithubId: number): Promise<RepoCall<SubIssueWriteResult>> {
    return this.#call<SubIssueWriteResult>({
      method,
      path,
      headers: { ...apiHeaders(`Bearer ${token.reveal()}`), 'Content-Type': 'application/json' },
      body: JSON.stringify(subIssueBody(subIssueGithubId)),
      maxBodyBytes: DEPENDENCY_WRITE_MAX_BYTES,
      onOk: () => ({ kind: 'ok' }),
    });
  }

  /**
   * Sends one request and classifies the answer; no redirect is followed.
   * @param {SubIssueRequest<T>} request - The request.
   * @returns {Promise<RepoCall<T>>} The typed result, the rate-limit headers and the status.
   */
  async #call<T extends ParentIssueResult | SubIssueWriteResult>(request: SubIssueRequest<T>): Promise<RepoCall<T>> {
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
