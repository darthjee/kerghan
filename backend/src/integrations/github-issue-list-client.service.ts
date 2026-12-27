import { Injectable } from '@nestjs/common';
import type { GithubIssueRepo, GithubOpenIssue, OpenIssuePageResult } from './github/github-issue-results.js';
import type { UnavailableReason } from './github/github-repo-results.js';
import { apiHeaders, GITHUB_API_URL, GithubClientError, send } from './github-client.service.js';
import { hasNextLink, rateLimitFields } from './github-http.js';
import { parseOpenIssuePage } from './github-issue-list-response.js';
import { openIssuesPath } from './github-issue-request.js';
import { classifyIssueResponse, ISSUE_LIST_MAX_BYTES } from './github-issue-response.js';
import type { RepoCall } from './github-repo-client.service.js';
import { unexpected } from './github-repo-response.js';
import type { Secret } from './secret.js';
import { Clock } from '../core/clock.js';

/**
 * The open-issue listing, a single fixed `GET`. Internal to the Integrations module (never
 * exported): only `IntegrationsGithubService` calls it.
 *
 * The URL is built from the stored repository row and the page number. No redirect is followed (a
 * `301` answers `moved`), and of the `Link` header only the presence of `rel="next"` is read, so
 * the credential is sent to no address GitHub answered.
 */
@Injectable()
export class GithubIssueListClientService {
  /**
   * @param {Clock} clock - The time source, for `now + Retry-After`.
   */
  constructor(private readonly clock: Clock) {}

  /**
   * `GET /repos/{owner}/{name}/issues?state=open&sort=created&direction=asc&per_page=100&page=N`.
   * @param {Secret<string>} token - The credential.
   * @param {GithubIssueRepo} repo - The repository.
   * @param {number} page - The 1-based page number.
   * @returns {Promise<RepoCall<OpenIssuePageResult>>} The typed page.
   */
  async listOpenIssues(token: Secret<string>, repo: GithubIssueRepo, page: number): Promise<RepoCall<OpenIssuePageResult>> {
    const url = `${GITHUB_API_URL}${openIssuesPath(repo, page)}`;
    const init: RequestInit = { method: 'GET', headers: apiHeaders(`Bearer ${token.reveal()}`) };
    let answer: { response: Response; body: string | null };

    try {
      answer = await send(url, init, ISSUE_LIST_MAX_BYTES, { redirect: 'manual' });
    } catch (error) {
      return { result: { kind: 'unavailable', reason: clientErrorReason(error) }, rateLimit: null, status: null };
    }

    const { response, body } = answer;
    const { status } = response;
    const rateLimit = rateLimitFields(response.headers);

    if (status === 301) {
      return { result: { kind: 'moved' }, rateLimit, status };
    }

    const failure = classifyIssueResponse('issue_list', status, rateLimit, true, this.clock) as OpenIssuePageResult | null;

    return { result: failure ?? okPage(body, response), rateLimit, status };
  }
}

/**
 * Reads a `200`: an over-size or non-array body is `unexpected`.
 * @param {string | null} body - The body text, or `null` when over the cap.
 * @param {Response} response - The response, for its `Link` header.
 * @returns {OpenIssuePageResult} The page.
 */
function okPage(body: string | null, response: Response): OpenIssuePageResult {
  const page: { issues: GithubOpenIssue[]; ignored: number } | null = parseOpenIssuePage(body);

  return page === null ? unexpected() : { kind: 'ok', ...page, hasNext: hasNextLink(response.headers.get('link')) };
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
