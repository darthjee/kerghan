import { inspect } from 'node:util';
import { FakeGithubClient } from './fake-github-client.js';
import { CANARY_FRAGMENT } from './integrations-harness.js';
import type { FakeLogger } from './integrations-harness.js';
import type { LoggerService } from '../../../core/logger.service.js';
import type { GithubClientService } from '../../github-client.service.js';
import type { IntegrationView } from '../../types/integration-type-strategy.js';
import { PatStrategy } from '../../types/pat/pat.strategy.js';

export { CANARY_FRAGMENT };

/** A recognisable classic token that must never leak anywhere. */
export const CLASSIC = 'ghp_CANARYcanary0000000000000000000000a1b2';
/** A recognisable fine-grained token that must never leak anywhere. */
export const FINE = 'github_pat_CANARYcanary00000000000000000c3d4';

/** The strategy plus its doubles. */
export interface PatStrategyHarness {
  strategy: PatStrategy;
  github: FakeGithubClient;
  logger: FakeLogger;
}

/**
 * Builds the strategy over the fake GitHub client and a fake logger.
 * @returns {PatStrategyHarness} The strategy and its doubles.
 */
export function buildPatStrategy(): PatStrategyHarness {
  const github = new FakeGithubClient();
  const logger: FakeLogger = { warn: jest.fn(), error: jest.fn(), info: jest.fn(), debug: jest.fn() };
  const strategy = new PatStrategy(github as unknown as GithubClientService, logger as unknown as LoggerService);

  return { strategy, github, logger };
}

/**
 * A stored PAT integration view.
 * @param {Partial<IntegrationView>} overrides - Fields to override.
 * @returns {IntegrationView} The view.
 */
export function view(overrides: Partial<IntegrationView> = {}): IntegrationView {
  return {
    uuid: '11111111-1111-4111-8111-111111111111',
    type: 'pat',
    status: 'active',
    statusReason: null,
    githubLogin: 'octocat',
    expiresAt: null,
    metadata: { tokenKind: 'classic', scopes: ['repo'], permissionsVerified: true },
    ...overrides,
  };
}

/**
 * Awaits a promise that must reject and answers its error.
 * @param {Promise<unknown>} promise - The promise expected to reject.
 * @returns {Promise<Error>} The rejection.
 */
export async function thrown(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }

  throw new Error('expected a rejection');
}

/**
 * Calls a function that must throw and answers its error.
 * @param {Function} fn - The function expected to throw.
 * @returns {Error} The thrown error.
 */
export function thrownSync(fn: () => unknown): Error {
  try {
    fn();
  } catch (error) {
    return error as Error;
  }

  throw new Error('expected a throw');
}

/**
 * Expects a value to carry no canary, as JSON and as inspected.
 * @param {unknown} value - The value to check.
 * @returns {void}
 */
export function expectNoCanary(value: unknown): void {
  expect(JSON.stringify(value) ?? '').not.toContain(CANARY_FRAGMENT);
  expect(inspect(value, { depth: 10 })).not.toContain(CANARY_FRAGMENT);
}

/**
 * Registers the shared hooks: a fresh strategy before every test and, after
 * it, no canary in any call of any logger level.
 * @param {Function} assign - Receives the harness built before each test.
 * @param {Function} current - Returns the harness to check after each test.
 * @returns {void}
 */
export function usePatStrategy(assign: (h: PatStrategyHarness) => void, current: () => PatStrategyHarness): void {
  beforeEach(() => {
    assign(buildPatStrategy());
  });

  afterEach(() => {
    const { logger } = current();

    expectNoCanary(logger.warn.mock.calls);
    expectNoCanary(logger.error.mock.calls);
    expectNoCanary(logger.info.mock.calls);
    expectNoCanary(logger.debug.mock.calls);
  });
}
