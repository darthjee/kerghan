import { inspect } from 'node:util';
import { FakeGithubClient } from './fake-github-client.js';
import { CANARY_CLIENT_SECRET, CLIENT_ID, ENABLED } from './oauth-app-flow-harness.js';
import { CANARY_CODE, CANARY_VERIFIER } from './github-client-harness.js';
import { CANARY_FRAGMENT } from './integrations-harness.js';
import type { LoggerService } from '../../../core/logger.service.js';
import type { GithubClientService } from '../../github-client.service.js';
import { Secret } from '../../secret.js';
import type { IntegrationView } from '../../types/integration-type-strategy.js';
import { OauthAppCodeExchangeService } from '../../types/oauth-app/oauth-app-code-exchange.service.js';
import type { OauthAppConfig } from '../../types/oauth-app/oauth-app-config.js';
import { OauthAppRevocationService } from '../../types/oauth-app/oauth-app-revocation.service.js';
import { OauthAppStrategy } from '../../types/oauth-app/oauth-app.strategy.js';

export {
  CANARY_CLIENT_SECRET,
  CANARY_CODE,
  CANARY_FRAGMENT,
  CANARY_VERIFIER,
  CLIENT_ID,
  ENABLED,
};

/** A client id that is not the server's. */
export const OTHER_CLIENT_ID = 'Ov23liOther000000000';
/** A recognisable token issued to somebody else. */
export const OTHER_TOKEN = 'gho_CANARYcanaryOTHER000000000000000000z9y8';

/** The strategy plus its doubles. */
export interface StrategyHarness {
  strategy: OauthAppStrategy;
  github: FakeGithubClient;
  logger: { debug: jest.Mock; info: jest.Mock; warn: jest.Mock; error: jest.Mock };
}

/**
 * Builds the strategy over the fake GitHub client and a fake logger.
 * @param {OauthAppConfig} config - The server config.
 * @returns {StrategyHarness} The strategy and its doubles.
 */
export function buildStrategy(config: OauthAppConfig = ENABLED): StrategyHarness {
  const github = new FakeGithubClient();
  const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const client = github as unknown as GithubClientService;
  const revocation = new OauthAppRevocationService(client, logger as unknown as LoggerService, config);
  const exchange = new OauthAppCodeExchangeService(client, logger as unknown as LoggerService, revocation);

  return { strategy: new OauthAppStrategy(client, exchange, revocation, config), github, logger };
}

/**
 * The `{ code, codeVerifier }` payload the flow service builds.
 * @returns {Secret} The payload.
 */
export function codePayload(): Secret {
  return new Secret({ code: CANARY_CODE, codeVerifier: CANARY_VERIFIER });
}

/**
 * A stored integration view.
 * @param {Record<string, unknown>} metadata - Its metadata.
 * @returns {IntegrationView} The view.
 */
export function view(metadata: Record<string, unknown> = { scopes: ['repo'], clientId: CLIENT_ID }): IntegrationView {
  return {
    uuid: '0b6c1f8e-3a52-4c1b-9d5a-6f2e7c8d9a10',
    type: 'oauth_app',
    status: 'active',
    statusReason: null,
    githubLogin: 'octocat',
    expiresAt: null,
    metadata,
  };
}

/**
 * Registers the shared hooks: a fresh enabled strategy before every test and,
 * after it, no canary in any logger call.
 * @param {Function} assign - Receives the harness built before each test.
 * @param {Function} current - Returns the harness to check after each test.
 * @returns {void}
 */
export function useOauthAppStrategy(assign: (h: StrategyHarness) => void, current: () => StrategyHarness): void {
  beforeEach(() => {
    assign(buildStrategy());
  });

  afterEach(() => {
    const logged = Object.values(current().logger).flatMap((mock) => mock.mock.calls);

    expect(inspect(logged, { depth: 10 })).not.toContain(CANARY_FRAGMENT);
  });
}
