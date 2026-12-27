import type { DependencyOperation } from './fake-dependency-scripts.js';
import type { GithubCase, GithubOperation, GithubResult } from './github-builders.js';
import type { GithubIssueChanges, GithubIssueRepo } from '../../github/github-issue-results.js';

// The call log, answer types and script slot keys of \`FakeIntegrationsGithubService\`.

/** A scripted answer: a builder case, or a typed result. */
export type FakeAnswer = GithubCase | GithubResult;

/** One logged call. */
export interface FakeCall {
  operation: GithubOperation | DependencyOperation | 'listUsableIntegrations' | 'listIntegrations';
  userId: number;
  integrationId?: number | null;
  /** The page (listings) or the `githubId` (`getRepository`). */
  page?: number;
  etag?: string | null;
  handle?: string;
  /** The repository passed to an issue or dependency operation (copied). */
  repo?: GithubIssueRepo;
  /** The issue number passed to `getIssue` / `updateIssue` / a dependency operation. */
  number?: number;
  /** The diff passed to `updateIssue` (copied), so a spec asserts the `PATCH` carried only the diff. */
  changes?: GithubIssueChanges;
  /** The blocking issue's global id passed to `addBlockedBy` / `removeBlockedBy`. */
  blockingGithubIssueId?: number;
  /** The sub-issue's global id passed to `addSubIssue` / `removeSubIssue`. */
  subIssueGithubId?: number;
  /** The names passed to `addLabels` (copied). */
  labels?: string[];
  /** The name passed to `removeLabel`. */
  label?: string;
}

/** The script slot that answers any page of a (integration, operation) pair. */
export const ANY_PAGE = '*';

/**
 * The script slot key.
 * @param {number | null} integrationId - The integration, or `null`.
 * @param {GithubOperation} operation - The operation.
 * @param {number | '*'} page - The page, `githubId` or `'*'`.
 * @returns {string} The key.
 */
export function slotKey(integrationId: number | null, operation: GithubOperation, page: number | '*'): string {
  return `${integrationId === null ? 'null' : integrationId}|${operation}|${page}`;
}

/**
 * Whether an answer is a builder case (rather than a typed result).
 * @param {FakeAnswer} answer - The answer.
 * @returns {boolean} `true` for a case.
 */
export function isCase(answer: FakeAnswer): answer is GithubCase {
  return typeof (answer as GithubCase).resultFor === 'function';
}
