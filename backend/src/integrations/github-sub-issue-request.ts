/**
 * The pure request-building half of the sub-issue client: the fixed paths and the write body,
 * built only from the stored `owner`, `name`, `number` and the sub-issue's global id.
 * Internal to the Integrations module.
 */
import type { GithubIssueRepo } from './github/github-issue-results.js';
import { assertPositiveInteger, issuePath } from './github-issue-request.js';

/**
 * `/repos/{owner}/{name}/issues/{number}/parent`.
 * @param {GithubIssueRepo} repo - The **sub-issue**'s repository.
 * @param {number} number - The **sub-issue**'s number.
 * @returns {string} The path.
 */
export function parentIssuePath(repo: GithubIssueRepo, number: number): string {
  return `${issuePath(repo, number)}/parent`;
}

/**
 * `/repos/{owner}/{name}/issues/{number}/sub_issues`, for `addSubIssue`.
 * @param {GithubIssueRepo} repo - The **parent**'s repository.
 * @param {number} number - The **parent**'s number.
 * @returns {string} The path.
 */
export function addSubIssuePath(repo: GithubIssueRepo, number: number): string {
  return `${issuePath(repo, number)}/sub_issues`;
}

/**
 * `/repos/{owner}/{name}/issues/{number}/sub_issue`, for `removeSubIssue`.
 * @param {GithubIssueRepo} repo - The **parent**'s repository.
 * @param {number} number - The **parent**'s number.
 * @returns {string} The path.
 */
export function removeSubIssuePath(repo: GithubIssueRepo, number: number): string {
  return `${issuePath(repo, number)}/sub_issue`;
}

/**
 * The body of both writes: the sub-issue's global id only (`replace_parent` is never sent).
 * @param {number} subIssueGithubId - The **sub-issue**'s global id.
 * @returns {Record<string, unknown>} `{ sub_issue_id }`.
 */
export function subIssueBody(subIssueGithubId: number): Record<string, unknown> {
  assertPositiveInteger(subIssueGithubId, 'subIssueGithubId');

  return { sub_issue_id: subIssueGithubId };
}
