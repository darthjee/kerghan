import { githubIssue, type DependencyCase } from './github-issue-builders.js';
import { jsonResponse, rawIssue } from './github-raw.js';
import type { ParentIssueResult } from '../../github/github-issue-results.js';

/**
 * `getParentIssue`'s `200`: the parent, as a raw issue with that global id.
 * @param {number} parentId - The parent's global id.
 * @returns {DependencyCase<ParentIssueResult>} The case.
 */
export function parentFound(parentId: number): DependencyCase<ParentIssueResult> {
  return {
    name: 'parentFound',
    raw: () => jsonResponse(200, rawIssue(githubIssue({ id: parentId }))),
    result: { kind: 'ok', parentId },
  };
}

/**
 * `getParentIssue`'s answer for an issue without a parent (`404`).
 * @returns {DependencyCase<ParentIssueResult>} The case.
 */
export function noParent(): DependencyCase<ParentIssueResult> {
  return { name: 'noParent', raw: () => jsonResponse(404, { message: 'Not Found' }), result: { kind: 'not_found' } };
}
