import { jsonResponse } from './github-builders.js';
import { CANARY_INSTALLATION_TOKEN, type GithubServiceHarness, START } from './integrations-github-harness.js';
import type { Integration } from '../../entities/integration.entity.js';

/** The user whose integrations the `IntegrationsGithubService` specs call with. */
export const USER = 1;
/** Another user, owning the foreign integrations. */
export const INTRUDER = 2;

/**
 * The mint's `201`.
 * @returns {Response} The response.
 */
export function minted(): Response {
  return jsonResponse(201, { token: CANARY_INSTALLATION_TOKEN, expires_at: new Date(START.getTime() + 3_600_000).toISOString() });
}

/**
 * The stored row.
 * @param {GithubServiceHarness} harness - The harness.
 * @param {Integration} row - A seeded row.
 * @returns {Integration} The stored row.
 */
export function stored(harness: GithubServiceHarness, row: Integration): Integration {
  return harness.repo.rows.find((candidate) => candidate.id === row.id) as Integration;
}

/** The repository the issue reads target. */
export const ISSUE_REPO = { githubId: 2 ** 31 + 4242, owner: 'octo-org', name: 'widgets' };
/** The issue number the issue reads target. */
export const ISSUE_NUMBER = 7;
/** An issue title canary: must never be logged. */
export const CANARY_TITLE = 'CANARYcanaryTITLE issue title';
/** An issue body canary: must never be logged. */
export const CANARY_BODY = 'CANARYcanaryBODY issue body';
