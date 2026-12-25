/**
 * The pure request-building half of the dependency client: the fixed paths and the write body,
 * built only from the stored `owner`, `name`, `number` and the blocking issue's global id.
 * Internal to the Integrations module.
 */
import type { GithubIssueRepo } from './github/github-issue-results.js';
import { assertPositiveInteger, issuePath } from './github-issue-request.js';

/**
 * `/repos/{owner}/{name}/issues/{number}/dependencies/blocked_by`.
 * @param {GithubIssueRepo} repo - The **blocked** issue's repository.
 * @param {number} number - The **blocked** issue's number.
 * @returns {string} The path.
 */
export function blockedByPath(repo: GithubIssueRepo, number: number): string {
  return `${issuePath(repo, number)}/dependencies/blocked_by`;
}

/**
 * The listing path of `getBlockedBy`: one page of 100, above GitHub's own cap of blockers per issue.
 * @param {GithubIssueRepo} repo - The **blocked** issue's repository.
 * @param {number} number - The **blocked** issue's number.
 * @returns {string} The path with its query.
 */
export function blockedByListPath(repo: GithubIssueRepo, number: number): string {
  return `${blockedByPath(repo, number)}?per_page=100`;
}

/**
 * `/repos/{owner}/{name}/issues/{number}/dependencies/blocked_by/{issue_id}`, for `removeBlockedBy`.
 * @param {GithubIssueRepo} repo - The **blocked** issue's repository.
 * @param {number} number - The **blocked** issue's number.
 * @param {number} blockingGithubIssueId - The **blocking** issue's global id.
 * @returns {string} The path.
 */
export function blockedByItemPath(repo: GithubIssueRepo, number: number, blockingGithubIssueId: number): string {
  assertPositiveInteger(blockingGithubIssueId, 'blockingGithubIssueId');

  return `${blockedByPath(repo, number)}/${blockingGithubIssueId}`;
}

/**
 * The body of `addBlockedBy`'s `POST`.
 * @param {number} blockingGithubIssueId - The **blocking** issue's global id.
 * @returns {Record<string, unknown>} `{ issue_id }`.
 */
export function addBlockedByBody(blockingGithubIssueId: number): Record<string, unknown> {
  assertPositiveInteger(blockingGithubIssueId, 'blockingGithubIssueId');

  return { issue_id: blockingGithubIssueId };
}
