const INTEGRATIONS_LINK = { href: '#/account/integrations', text: 'Integrations' };
const GITHUB_UNAVAILABLE = 'GitHub is unavailable or rate limited — try again later.';

/**
 * Describe an Add error with no specific mapping.
 *
 * @param {{message: (string|undefined)}|undefined} error - The error.
 * @returns {{message: string}} The error's own message, or a generic one.
 */
function fallback(error) {
  return { message: error?.message || 'Request failed' };
}

/**
 * Describe a `502` Add error.
 *
 * @description The backend's `502` always carries a `code` (`GITHUB_UNAVAILABLE` /
 * `BAD_GATEWAY`), so only that one maps to the GitHub message. A `502` without a `code` is the
 * proxy's "backend unreachable" answer, which falls back to the error's own message (the
 * "Kerghan is temporarily unavailable" text built by `ApiClient`).
 * @param {{code: (string|undefined), message: (string|undefined)}} error - The error.
 * @returns {{message: string}} The inline error.
 */
function badGateway(error) {
  return error.code ? { message: GITHUB_UNAVAILABLE } : fallback(error);
}

/**
 * Describe a `429` Add error.
 *
 * @param {{retryAfterSeconds: (number|undefined)}} error - The error.
 * @returns {{message: string}} The inline error.
 */
function rateLimited(error) {
  const seconds = error.retryAfterSeconds;

  return {
    message: seconds === undefined
      ? 'Too many repositories added — try again shortly.'
      : `Too many repositories added — try again in ${seconds} s.`,
  };
}

/**
 * Inline Add errors by HTTP status; a function receives the error.
 *
 * @type {Map<number, Function>}
 */
const BY_STATUS = new Map([
  [404, () => ({ message: 'Repository not found on GitHub.' })],
  [502, badGateway],
  [503, () => ({ message: GITHUB_UNAVAILABLE })],
  [429, rateLimited],
]);

/**
 * Maps the Add route's errors to the inline error shown on the row.
 */
const AddErrorMessages = {
  /**
   * Describe a failed Add.
   *
   * @param {{status: number, code: (string|undefined), message: string}} error - The thrown
   *   error (usually an `ApiError`).
   * @returns {{message: string, link: ({href: string, text: string}|undefined)}} The inline
   *   error, with a link when the user can fix it elsewhere.
   */
  describe(error) {
    if (error?.code === 'REPOSITORY_SOURCE_UNUSABLE') {
      return {
        message: 'Fix the integration that sees this repository in',
        link: INTEGRATIONS_LINK,
      };
    }

    const build = BY_STATUS.get(error?.status);

    return build ? build(error) : fallback(error);
  },
};

export default AddErrorMessages;
