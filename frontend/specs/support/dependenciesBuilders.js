import { ISSUE_ID, PROJECT_ID } from './issuesBuilders.js';

/** A well-formed uuid of another issue, for specs. */
export const OTHER_ISSUE_ID = '33333333-3333-4333-8333-333333333333';

/**
 * Build a dependency entry, defaulting to an open, local one in the same project.
 *
 * @param {object} [overrides] - Fields replacing the defaults.
 * @param {object} [issue] - Fields replacing the other issue's defaults.
 * @returns {object} The entry.
 */
export function buildDependency(overrides = {}, issue = {}) {
  return {
    issue: {
      id: OTHER_ISSUE_ID, title: 'Set up the database', state: 'open', projectId: PROJECT_ID, ...issue,
    },
    createdAt: '2026-11-07T10:00:00.000Z',
    syncState: 'local',
    syncFailedReason: null,
    ...overrides,
  };
}

export { ISSUE_ID, PROJECT_ID };
