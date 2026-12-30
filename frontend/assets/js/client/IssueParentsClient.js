import ApiClient from './ApiClient.js';
import { issuePath } from './issuePaths.js';

/**
 * HTTP client for an issue's parent and sub-issues.
 *
 * @description Follows the `IssuesClient` contract: `undefined` on an expired session, `ApiError`
 * otherwise, and no request for an id that is not a uuid.
 */
const IssueParentsClient = {
  /**
   * List an issue's sub-issues.
   *
   * @param {string} projectId - The project's uuid.
   * @param {string} issueId - The parent issue's uuid.
   * @returns {Promise<{subIssues: Array<object>}>} The sub-issue entries.
   */
  async subIssues(projectId, issueId) {
    return ApiClient.postJson(issuePath(projectId, issueId, 'sub-issues'), {});
  },

  /**
   * Set an issue's parent.
   *
   * @param {string} projectId - The project's uuid.
   * @param {string} issueId - The child issue's uuid.
   * @param {{parentIssueId: string}} fields - The parent issue's uuid.
   * @returns {Promise<{issue: object}>} The child issue.
   */
  async setParent(projectId, issueId, { parentIssueId }) {
    return ApiClient.postJson(issuePath(projectId, issueId, 'parent/set'), { parentIssueId });
  },

  /**
   * Remove an issue's parent.
   *
   * @param {string} projectId - The project's uuid.
   * @param {string} issueId - The child issue's uuid.
   * @returns {Promise<{issue: object}>} The child issue.
   */
  async removeParent(projectId, issueId) {
    return ApiClient.postJson(issuePath(projectId, issueId, 'parent/remove'), {});
  },
};

export default IssueParentsClient;
