/**
 * The text a command prints on stderr for a failure. It is the error's message;
 * when that is empty (possible with an `AggregateError` from a refused
 * connection) it is the error's `code`, or else its `name`. A value that is not
 * an `Error` goes through `String()`. It never serializes the error object,
 * which may carry query parameters.
 * @param {unknown} error - The thrown value.
 * @returns {string} A non-blank, single-line description.
 */
export function cliErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }

  if (error.message !== '') {
    return error.message;
  }

  const code = (error as { code?: unknown }).code;

  return typeof code === 'string' && code !== '' ? code : error.name;
}
