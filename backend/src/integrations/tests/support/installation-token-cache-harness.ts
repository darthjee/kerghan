/**
 * Shared support for the installation-token cache specs
 * (`github-installation-token-cache.*.spec.ts`): the mint builder, the recorded
 * call helpers and the setup of a `github_app` integration over the real services.
 */
import { githubRepo, jsonResponse, listingPage, replyOnce } from './github-builders.js';
import { MINT_PATH } from './integrations-github-contract.js';
import { stored, USER } from './integrations-github-fixtures.js';
import {
  buildGithubServiceHarness,
  CANARY_INSTALLATION_TOKEN,
  type GithubServiceHarness,
  START,
} from './integrations-github-harness.js';
import { fetchCalls, fetchMock, installNoNetworkGuard } from './no-network-guard.js';
import type { Integration } from '../../entities/integration.entity.js';

export { MINT_PATH, USER };

/** The lifetime, in milliseconds, of a minted token. */
export const HOUR = 3_600_000;

/**
 * A mint `201` for a given token and lifetime.
 * @param {string} [token] - The minted token.
 * @param {number} [lifetimeMs] - How long it lives from `START`.
 * @returns {Response} The response.
 */
export function mintedFor(token: string = CANARY_INSTALLATION_TOKEN, lifetimeMs: number = HOUR): Response {
  return jsonResponse(201, { token, expires_at: new Date(START.getTime() + lifetimeMs).toISOString() });
}

/**
 * The paths of the fetch calls so far.
 * @returns {string[]} The paths.
 */
export function paths(): string[] {
  return fetchCalls().map(({ url }) => new URL(url).pathname);
}

/**
 * Number of mints so far.
 * @returns {number} The count.
 */
export function mints(): number {
  return paths().filter((path) => path === MINT_PATH).length;
}

/** The services and the `github_app` row under test, rebuilt before each test. */
export interface InstallationTokenCacheHarness {
  readonly harness: GithubServiceHarness;
  readonly row: Integration;
  /** Lists the first repository page of the row's installation. */
  list(): ReturnType<GithubServiceHarness['service']['listRepositories']>;
  /** Scripts one installation listing page. */
  okPage(): void;
  /** The row as stored now. */
  stored(): Integration;
}

/**
 * Installs the no-network guard and registers a fresh service harness with a
 * seeded `github_app` integration before every test of the calling `describe` block.
 * @returns {InstallationTokenCacheHarness} Accessors over what was built for the running test.
 */
export function useInstallationTokenCache(): InstallationTokenCacheHarness {
  let harness: GithubServiceHarness;
  let row: Integration;

  installNoNetworkGuard();

  beforeEach(async () => {
    harness = buildGithubServiceHarness();
    row = await harness.seed({ type: 'github_app' });
  });

  return {
    get harness() {
      return harness;
    },
    get row() {
      return row;
    },
    list: () => harness.service.listRepositories(USER, row.id, 1),
    okPage: () => replyOnce(fetchMock(), listingPage(1, [githubRepo()]), 'installation'),
    stored: () => stored(harness, row),
  };
}
