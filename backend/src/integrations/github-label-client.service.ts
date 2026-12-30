import { Injectable } from '@nestjs/common';
import type { AddLabelsResult, GithubIssueRepo, RemoveLabelResult } from './github/github-issue-results.js';
import type { UnavailableReason } from './github/github-repo-results.js';
import { apiHeaders, GITHUB_API_URL, GithubClientError, send } from './github-client.service.js';
import { classifyDependencyResponse, parseJsonArrayBody } from './github-dependency-response.js';
import { rateLimitFields } from './github-http.js';
import { parseLabelNames } from './github-issue-response.js';
import { labelPath, labelsPath } from './github-label-request.js';
import type { RepoCall } from './github-repo-client.service.js';
import { isRateLimitAnswer, unexpected } from './github-repo-response.js';
import type { Secret } from './secret.js';
import { Clock } from '../core/clock.js';

/** The largest label answer accepted: the issue's labels, at most a few hundred short objects. */
export const LABELS_BODY_MAX_BYTES = 512 * 1024;

/** One label call: what is sent and how a success is read. */
interface LabelRequest<T> {
  method: 'POST' | 'DELETE';
  path: string;
  headers: Record<string, string>;
  body?: string;
  onOk: (body: string | null) => T;
}

/**
 * The two fixed label writes of an issue (`docs/agents/modules/integrations/github-service/issues.md#operations`).
 * Internal to the Integrations module (never exported): only `IntegrationsGithubIssueWriter` calls
 * it. Repository labels are never created, edited or deleted. No redirect is ever followed: a
 * `3xx` answers `unavailable{redirect}`.
 */
@Injectable()
export class GithubLabelClientService {
  /**
   * @param {Clock} clock - The time source, for `now + Retry-After`.
   */
  constructor(private readonly clock: Clock) {}

  /**
   * `POST /repos/{owner}/{name}/issues/{number}/labels` with `{ labels }`.
   * @param {Secret<string>} token - The credential.
   * @param {GithubIssueRepo} repo - The repository.
   * @param {number} number - The issue number.
   * @param {string[]} names - The names to add.
   * @returns {Promise<RepoCall<AddLabelsResult>>} The typed result.
   */
  addLabels(token: Secret<string>, repo: GithubIssueRepo, number: number, names: string[]): Promise<RepoCall<AddLabelsResult>> {
    return this.#call<AddLabelsResult>({
      method: 'POST',
      path: labelsPath(repo, number),
      headers: { ...apiHeaders(`Bearer ${token.reveal()}`), 'Content-Type': 'application/json' },
      body: JSON.stringify({ labels: [...names] }),
      onOk: (body) => {
        const labels = parseLabelNames(parseJsonArrayBody(body));

        return labels === null ? unexpected() : { kind: 'ok', labels };
      },
    });
  }

  /**
   * `DELETE /repos/{owner}/{name}/issues/{number}/labels/{name}`. A `404` is not special-cased
   * here: the caller treats it as success.
   * @param {Secret<string>} token - The credential.
   * @param {GithubIssueRepo} repo - The repository.
   * @param {number} number - The issue number.
   * @param {string} name - The label name.
   * @returns {Promise<RepoCall<RemoveLabelResult>>} The typed result.
   */
  removeLabel(token: Secret<string>, repo: GithubIssueRepo, number: number, name: string): Promise<RepoCall<RemoveLabelResult>> {
    return this.#call<RemoveLabelResult>({
      method: 'DELETE',
      path: labelPath(repo, number, name),
      headers: apiHeaders(`Bearer ${token.reveal()}`),
      onOk: () => ({ kind: 'ok' }),
    });
  }

  /**
   * Sends one label request and classifies the answer; no redirect is followed.
   * @param {LabelRequest<T>} request - The request.
   * @returns {Promise<RepoCall<T>>} The typed result, the rate-limit headers and the status.
   */
  async #call<T extends AddLabelsResult | RemoveLabelResult>(request: LabelRequest<T>): Promise<RepoCall<T>> {
    try {
      const init: RequestInit = { method: request.method, headers: request.headers };

      if (request.body !== undefined) {
        init.body = request.body;
      }

      const { response, body } = await send(`${GITHUB_API_URL}${request.path}`, init, LABELS_BODY_MAX_BYTES, { redirect: 'manual' });
      const rateLimit = rateLimitFields(response.headers);
      // A `410` is a deleted issue, or issues turned off; every other status maps as a dependency's does.
      const classified = response.status === 410 && !isRateLimitAnswer(response.status, rateLimit)
        ? { kind: 'gone' as const }
        : classifyDependencyResponse(response.status, rateLimit, this.clock);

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
