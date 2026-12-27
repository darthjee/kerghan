/**
 * The pure request-building half of the label client: the fixed paths and the write body, built
 * only from the stored `owner`, `name`, `number` and the label names. Internal to the Integrations
 * module.
 */
import type { GithubIssueRepo } from './github/github-issue-results.js';
import { issuePath } from './github-issue-request.js';
import { isAddressableLabel } from '../core/label-key.js';

/**
 * `/repos/{owner}/{name}/issues/{number}/labels`.
 * @param {GithubIssueRepo} repo - The repository.
 * @param {number} number - The issue number.
 * @returns {string} The path.
 */
export function labelsPath(repo: GithubIssueRepo, number: number): string {
  return `${issuePath(repo, number)}/labels`;
}

/**
 * `/repos/{owner}/{name}/issues/{number}/labels/{name}`, the name URL-encoded as one segment (it
 * may hold `/`, spaces, `#` or `?`).
 * @param {GithubIssueRepo} repo - The repository.
 * @param {number} number - The issue number.
 * @param {string} name - The label name.
 * @returns {string} The path.
 * @throws {RangeError} For a name no segment can carry; the message never echoes it.
 */
export function labelPath(repo: GithubIssueRepo, number: number, name: string): string {
  if (!isAddressableLabel(name)) {
    throw new RangeError('the label name cannot be a path segment');
  }

  return `${labelsPath(repo, number)}/${encodeURIComponent(name)}`;
}
