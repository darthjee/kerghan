/**
 * The pure half of the dependency client: the status classification and the body parsing of
 * `getBlockedBy`, `addBlockedBy` and `removeBlockedBy`. Rate limits are read from headers only.
 * A `404` on `removeBlockedBy` is treated as success by the caller (already gone), not here: this
 * classifier stays a plain status map, like `classifyIssueResponse`.
 */
import type { DependencyFailure } from './github/github-issue-results.js';
import type { RepoFailure } from './github/github-repo-results.js';
import type { GithubRateLimitFields } from './github-http.js';
import { classifyRange, isGithubId, isRateLimitAnswer, resetAtFor } from './github-repo-response.js';
import type { Clock } from '../core/clock.js';

/** The largest `getBlockedBy` listing body accepted. */
export const DEPENDENCY_LIST_MAX_BYTES = 4 * 1024 * 1024;
/** The largest `addBlockedBy` / `removeBlockedBy` response body accepted (its content is unused). */
export const DEPENDENCY_WRITE_MAX_BYTES = 64 * 1024;

/** What a non-`2xx` dependency answer classifies as. */
export type DependencyClassification = DependencyFailure | RepoFailure;

/**
 * Classifies a dependency answer by its status and rate-limit headers.
 * @param {number} status - The HTTP status.
 * @param {GithubRateLimitFields} rateLimit - The normalised rate-limit headers.
 * @param {Clock} clock - The time source, for `now + Retry-After`.
 * @returns {DependencyClassification | null} The classification, or `null` for a `200`/`201`/`204`.
 */
export function classifyDependencyResponse(status: number, rateLimit: GithubRateLimitFields, clock: Clock): DependencyClassification | null {
  if (status === 200 || status === 201 || status === 204) {
    return null;
  }

  if (isRateLimitAnswer(status, rateLimit)) {
    return { kind: 'rate_limited', resetAt: resetAtFor(rateLimit, clock) };
  }

  return classifyDependencyStatus(status);
}

/**
 * Parses `getBlockedBy`'s `200` body: an array of GitHub issues, keeping only each one's id.
 * Malformed entries are dropped rather than failing the whole list.
 * @param {unknown} raw - The parsed JSON.
 * @returns {number[] | null} The blocking ids, or `null` when the body is not an array.
 */
export function parseBlockingIds(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }

  return raw
    .map((entry) => (typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>).id : undefined))
    .filter(isGithubId);
}

/**
 * Parses a JSON array body, tolerating an over-cap or unparseable body.
 * @param {string | null} body - The body text, or `null` when over the cap.
 * @returns {unknown} The parsed value, or `null` when absent or unparseable.
 */
export function parseJsonArrayBody(body: string | null): unknown {
  if (body === null) {
    return null;
  }

  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

/**
 * Maps the statuses that are not a rate limit.
 * @param {number} status - The HTTP status.
 * @returns {DependencyClassification} The classification.
 */
function classifyDependencyStatus(status: number): DependencyClassification {
  switch (status) {
    case 401:
      return { kind: 'invalid_credentials' };
    case 403:
      return { kind: 'forbidden' };
    case 404:
      return { kind: 'not_found' };
    case 422:
      return { kind: 'unprocessable' };
    default:
      return classifyRange(status);
  }
}
