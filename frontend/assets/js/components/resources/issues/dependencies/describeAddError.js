import ProjectErrorMessages from '../../projects/errors/errorMessages.js';

const ALREADY_EXISTS_MESSAGE = 'Already in this list';

/**
 * Describe a refused "add a dependency" call, for the picker.
 *
 * @param {{code: (string|undefined), message: string}} error - The thrown error.
 * @returns {{message: string}} "Already in this list" for a duplicate, otherwise the shared
 *   description (the API's own message for a self dependency, a `404` or a rate limit).
 */
export default function describeAddError(error) {
  if (error?.code === 'ISSUE_DEPENDENCY_ALREADY_EXISTS') {
    return { message: ALREADY_EXISTS_MESSAGE };
  }

  return ProjectErrorMessages.describe(error);
}
