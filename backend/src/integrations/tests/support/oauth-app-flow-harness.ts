import { inspect } from 'node:util';
import { CANARY_CODE, OWNER } from './github-app-flow-helpers.js';
import { createInMemoryOauthStateRepo, InMemoryOauthStateRepo } from './in-memory-oauth-states.js';
import { buildIntegrationsHarness, CANARY_FRAGMENT, IntegrationsHarness } from './integrations-harness.js';
import type { LoggerService } from '../../../core/logger.service.js';
import type { GithubClientService } from '../../github-client.service.js';
import { Secret } from '../../secret.js';
import { OauthAppCodeExchangeService } from '../../types/oauth-app/oauth-app-code-exchange.service.js';
import { OauthAppConfig } from '../../types/oauth-app/oauth-app-config.js';
import { OauthAppFlowService } from '../../types/oauth-app/oauth-app-flow.service.js';
import { OauthAppRevocationService } from '../../types/oauth-app/oauth-app-revocation.service.js';
import { OauthAppStrategy } from '../../types/oauth-app/oauth-app.strategy.js';
import { OauthStateService } from '../../types/oauth-app/oauth-state.service.js';

/** The OAuth App's client id. */
export const CLIENT_ID = 'Ov23liAbCdEf01234567';
/** A recognisable client secret that must never leak anywhere. */
export const CANARY_CLIENT_SECRET = 'CANARYcanarySECRET0123456789abcdef012345';
/** The registered callback URL. */
export const CALLBACK_URL = 'https://kerghan.example.com/integrations/oauth_app/callback';

/** A server config with the OAuth App type enabled. */
export const ENABLED: OauthAppConfig = {
  enabled: true,
  clientId: CLIENT_ID,
  clientSecret: new Secret(CANARY_CLIENT_SECRET),
  callbackUrl: CALLBACK_URL,
};

/** The shared integrations harness plus the OAuth App flow. */
export interface FlowHarness extends IntegrationsHarness {
  flow: OauthAppFlowService;
  states: InMemoryOauthStateRepo;
}

/**
 * Wires the flow service over the shared harness and the in-memory state table.
 * @param {OauthAppConfig} config - The server config.
 * @param {number} [maxPerUser] - The per-user cap.
 * @returns {FlowHarness} The flow and its collaborators.
 */
export function buildFlow(config: OauthAppConfig = ENABLED, maxPerUser?: number): FlowHarness {
  const harness = buildIntegrationsHarness({ maxPerUser, maxAttempts: 3 });
  const client = harness.github as unknown as GithubClientService;
  const logger = harness.logger as unknown as LoggerService;
  const revocation = new OauthAppRevocationService(client, logger, config);
  const strategy = new OauthAppStrategy(
    client,
    new OauthAppCodeExchangeService(client, logger, revocation),
    revocation,
    config,
  );
  const states = createInMemoryOauthStateRepo();
  const flow = new OauthAppFlowService(
    strategy,
    new OauthStateService(states as never),
    harness.store,
    harness.credentials,
    harness.encryption,
    harness.service,
  );

  return { ...harness, flow, states };
}

/**
 * Starts a flow and extracts the `state` from the authorize URL.
 * @param {FlowHarness} h - The harness.
 * @param {object} body - The start body.
 * @param {string} [body.label] - The label (create).
 * @param {string} [body.integrationId] - The target (replace).
 * @param {number} [userId] - The caller.
 * @returns {Promise<string>} The `state` value.
 */
export async function startState(h: FlowHarness, body: { label?: string; integrationId?: string }, userId = OWNER): Promise<string> {
  const { authorizeUrl } = await h.flow.start(userId, body);

  return new URL(authorizeUrl).searchParams.get('state') as string;
}

/**
 * Creates an `oauth_app` integration through the whole flow, then resets the fake.
 * @param {FlowHarness} h - The harness.
 * @param {string} [label] - The label.
 * @returns {Promise<string>} The new integration's uuid.
 */
export async function connect(h: FlowHarness, label = 'Work'): Promise<string> {
  const state = await startState(h, { label });
  const { integration } = await h.flow.callback(OWNER, { code: CANARY_CODE, state });

  h.github.reset();

  return integration.id;
}

/**
 * Registers the shared hooks: a fresh enabled harness before every test and,
 * after it, no canary in any logger call or stored row's `metadata`.
 * The check reads the harness through `current`, so a test that reassigns its
 * harness is checked against the new one.
 * @param {Function} assign - Receives the harness built before each test.
 * @param {Function} current - Returns the harness to check after each test.
 * @returns {void}
 */
export function useOauthAppFlow(assign: (h: FlowHarness) => void, current: () => FlowHarness): void {
  beforeEach(() => {
    assign(buildFlow());
  });

  afterEach(() => {
    const h = current();
    const logged = Object.values(h.logger).flatMap((mock) => mock.mock.calls);

    expect(inspect(logged, { depth: 10 })).not.toContain(CANARY_FRAGMENT);
    expect(JSON.stringify(h.repo.rows.map((row) => row.metadata))).not.toContain(CANARY_FRAGMENT);
  });
}
