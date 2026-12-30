import ApiClient from './ApiClient.js';
import { collectionPath } from './issuePaths.js';

/**
 * HTTP client for the bulk import of a repository's open GitHub issues.
 *
 * @description Follows the `IssuesClient` contract: `undefined` on an expired session, `ApiError`
 * otherwise, and no request for an id that is not a uuid.
 */
const IssueImportClient = {
  /**
   * Start an import run, or read the one already going.
   *
   * @param {string} projectId - The project's uuid.
   * @returns {Promise<{import: object}>} The run.
   */
  async start(projectId) {
    return ApiClient.postJson(collectionPath(projectId, '/import-open'), {});
  },

  /**
   * Read the state of the project's import.
   *
   * @param {string} projectId - The project's uuid.
   * @returns {Promise<{import: (object|null)}>} The run, `null` when never imported.
   */
  async status(projectId) {
    return ApiClient.postJson(collectionPath(projectId, '/import-open/status'), {});
  },
};

export default IssueImportClient;
