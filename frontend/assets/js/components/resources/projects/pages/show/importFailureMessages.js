/** The sentence of a failure reason the page does not know. */
export const GENERIC_IMPORT_FAILURE = 'The import failed.';

/**
 * The sentence of each `failureReason` of a failed bulk import.
 *
 * @type {Map<string, string>}
 */
const IMPORT_FAILURE_MESSAGES = new Map([
  ['rate_limited', 'GitHub\'s rate limit was reached.'],
  ['credential_unusable', 'No usable GitHub credential can access this repository.'],
  ['github_unavailable', 'GitHub is unavailable right now.'],
  ['repository_unavailable', 'The project\'s repository is unavailable.'],
  ['repository_changed', 'The project\'s repository changed during the import.'],
  ['interrupted', 'The import stopped before finishing.'],
]);

export default IMPORT_FAILURE_MESSAGES;
