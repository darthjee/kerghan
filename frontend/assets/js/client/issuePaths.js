import pathId from './pathId.js';

/**
 * Build the path of a project-level issues route.
 *
 * @description Shared by the issue clients.
 * @param {string} projectId - The project's uuid.
 * @param {string} action - The route's last segment (e.g. `/create`), or `''` for the listing.
 * @returns {string} The request path, with the id validated and encoded.
 */
export function collectionPath(projectId, action) {
  return `/projects/${pathId(projectId)}/issues${action}.json`;
}

/**
 * Build the path of an issue route.
 *
 * @description Shared by the issue clients.
 * @param {string} projectId - The project's uuid.
 * @param {string} issueId - The issue's uuid.
 * @param {string} action - The route's last segment (e.g. `show`).
 * @returns {string} The request path, with both ids validated and encoded.
 */
export function issuePath(projectId, issueId, action) {
  return `/projects/${pathId(projectId)}/issues/${pathId(issueId)}/${action}.json`;
}
