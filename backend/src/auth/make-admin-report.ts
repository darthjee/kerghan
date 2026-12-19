import type { AdminPromotionResult } from './admin-promotion.service.js';

/** Exit codes of the `auth:make-admin` command. */
export const MakeAdminExitCode = {
  /** Promoted, or already an approved admin. */
  OK: 0,
  /** Any other failure (database, configuration, concurrent change). */
  FAILURE: 1,
  /** Usage: not exactly one non-empty argument. */
  USAGE: 2,
  /** The default user, which is not an admin. */
  DEFAULT_USER: 3,
  /** The user was not found. */
  NOT_FOUND: 4,
  /** The user is `denied`. */
  DENIED: 5,
} as const;

/** The usage line printed to stderr on a bad argument list. */
export const MAKE_ADMIN_USAGE = 'usage: make-admin <username>';

/** What the command prints and how it exits. */
export interface MakeAdminReport {
  stream: 'stdout' | 'stderr';
  line: string;
  exitCode: number;
}

// Characters JSON.stringify leaves as they are but that can rewrite or hide
// terminal output: DEL, C1 controls, line/paragraph separators and the
// bidirectional formatting characters.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARACTERS = /[\u007F-\u009F\u061C\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/g;

/**
 * Checks the command's arguments: exactly one, non-empty, taken verbatim
 * (even when it starts with `-`).
 * @param {string[]} args - The arguments after the script name.
 * @returns {string | null} The username, or `null` when the arguments are invalid.
 */
export function parseMakeAdminArgs(args: string[]): string | null {
  return args.length === 1 && args[0] !== '' ? args[0] : null;
}

/**
 * Quotes a username for output: `JSON.stringify` (which escapes quotes,
 * backslashes and the ASCII control characters), plus a `\uXXXX` escape for
 * the remaining control and bidirectional formatting characters.
 * @param {string} username - The username to print.
 * @returns {string} The quoted, escaped username.
 */
export function quoteUsername(username: string): string {
  return JSON.stringify(username).replace(UNSAFE_CHARACTERS, (char) =>
    `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/**
 * The report for a bad argument list.
 * @returns {MakeAdminReport} The usage line on stderr, exit code 2.
 */
export function usageReport(): MakeAdminReport {
  return { stream: 'stderr', line: MAKE_ADMIN_USAGE, exitCode: MakeAdminExitCode.USAGE };
}

/**
 * The report for an unexpected error: the message only, never the error
 * object (a driver error may carry query parameters or connection settings).
 * @param {unknown} error - What was thrown.
 * @returns {MakeAdminReport} The message on stderr, exit code 1.
 */
export function failureReport(error: unknown): MakeAdminReport {
  const message = error instanceof Error ? error.message : String(error);

  return { stream: 'stderr', line: message, exitCode: MakeAdminExitCode.FAILURE };
}

/**
 * Maps a promotion result to the line printed, its stream and the exit code.
 * @param {AdminPromotionResult} result - What `AdminPromotionService#promote` returned.
 * @param {string} requested - The username as given on the command line (only
 *   used for `not_found`, which carries no stored username).
 * @returns {MakeAdminReport} The report to print.
 */
export function reportPromotion(result: AdminPromotionResult, requested: string): MakeAdminReport {
  switch (result.outcome) {
    case 'promoted':
      return ok(`${quoteUsername(result.username)} is now an admin`);
    case 'approved_and_promoted':
      return ok(`${quoteUsername(result.username)} was pending: approved and made an admin`);
    case 'already_admin':
      return ok(`${quoteUsername(result.username)} is already an admin`);
    case 'default_user':
      return error(
        `${quoteUsername(result.username)} is the default user and is not an admin`,
        MakeAdminExitCode.DEFAULT_USER,
      );
    case 'denied':
      return error(`${quoteUsername(result.username)} is denied and cannot be made an admin`, MakeAdminExitCode.DENIED);
    case 'conflict':
      return error(
        `${quoteUsername(result.username)} was changed by someone else meanwhile: nothing was changed`,
        MakeAdminExitCode.FAILURE,
      );
    case 'not_found':
      return error(`user ${quoteUsername(requested)} not found`, MakeAdminExitCode.NOT_FOUND);
  }
}

function ok(line: string): MakeAdminReport {
  return { stream: 'stdout', line, exitCode: MakeAdminExitCode.OK };
}

function error(line: string, exitCode: number): MakeAdminReport {
  return { stream: 'stderr', line, exitCode };
}
