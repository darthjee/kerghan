import { installNoNetworkGuard } from './no-network-guard.js';
import { FakeClock } from '../../../core/tests/support/fake-clock.js';
import { GithubRepoClientService } from '../../github-repo-client.service.js';
import { Secret } from '../../secret.js';

/** A recognisable token that must never leak anywhere. */
export const TOKEN = new Secret('ghp_CANARYcanaryCLIENT00000000000000000a1b2');
/** The instant every test's fake clock starts at. */
export const START = new Date('2026-01-01T00:00:00Z');

/** The client under test and its fake clock, rebuilt before each test. */
export interface GithubRepoClientHarness {
  readonly client: GithubRepoClientService;
  readonly clock: FakeClock;
}

/**
 * Installs the no-network guard and registers a fresh fake clock and client
 * before every test of the calling `describe` block.
 * @returns {GithubRepoClientHarness} Getters over the client and clock built for the running test.
 */
export function useGithubRepoClient(): GithubRepoClientHarness {
  let clock: FakeClock;
  let client: GithubRepoClientService;

  installNoNetworkGuard();

  beforeEach(() => {
    clock = new FakeClock(START);
    client = new GithubRepoClientService(clock);
  });

  return {
    get client() {
      return client;
    },
    get clock() {
      return clock;
    },
  };
}
