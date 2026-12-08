import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  call,
  IntegrationsTestContext,
  TEST_OAUTH_CLIENT_ID,
} from './build-integrations-test-app.js';
import { CANARY_OAUTH_TOKEN } from './fake-github-client.js';
import { CANARY_CODE, CANARY_STATE, MISSING } from './github-app-e2e.js';
import { CANARY_FRAGMENT } from './integrations-harness.js';
import { IntegrationsEncryptionService } from '../../integrations-encryption.service.js';
import { Secret } from '../../secret.js';

export { CANARY_CODE, CANARY_STATE, MISSING };

/** The OAuth App start route. */
export const START = '/integrations/oauth_app/start.json';
/** The OAuth App callback route. */
export const CALLBACK = '/integrations/oauth_app/callback.json';
/** A recognisable replacement token that must never leak anywhere. */
export const CANARY_NEW_TOKEN = 'gho_CANARYcanaryNEW0000000000000000000n3w4';

/**
 * `POST /integrations/oauth_app/start.json`.
 * @param {IntegrationsTestContext} ctx - The context.
 * @param {string | undefined} cookie - The caller's cookie.
 * @param {object} body - The body.
 * @returns {request.Test} The pending request.
 */
export function start(ctx: IntegrationsTestContext, cookie: string | undefined, body: object): request.Test {
  return call(ctx.app, 'post', START, cookie).send(body);
}

/**
 * `POST /integrations/oauth_app/callback.json`.
 * @param {IntegrationsTestContext} ctx - The context.
 * @param {string | undefined} cookie - The caller's cookie.
 * @param {object} body - The body.
 * @returns {request.Test} The pending request.
 */
export function callback(ctx: IntegrationsTestContext, cookie: string | undefined, body: object): request.Test {
  return call(ctx.app, 'post', CALLBACK, cookie).send(body);
}

/**
 * Starts a flow as the owner and returns its `state`.
 * @param {IntegrationsTestContext} ctx - The context.
 * @param {object} body - The start body.
 * @returns {Promise<string>} The `state`.
 */
export async function startState(ctx: IntegrationsTestContext, body: object): Promise<string> {
  const response = await start(ctx, ctx.owner, body).expect(200);

  return new URL(response.body.authorizeUrl).searchParams.get('state') as string;
}

/**
 * Connects an `oauth_app` integration as the owner, through both routes.
 * @param {IntegrationsTestContext} ctx - The context.
 * @param {string} [label] - The label.
 * @returns {Promise<string>} The integration's id.
 */
export async function connect(ctx: IntegrationsTestContext, label = 'Work'): Promise<string> {
  const state = await startState(ctx, { label });
  const response = await callback(ctx, ctx.owner, { code: CANARY_CODE, state }).expect(201);

  ctx.github.reset();

  return response.body.id;
}

/**
 * Asserts a response carries no canary.
 * @param {request.Response} response - The response.
 * @returns {void}
 */
export function expectNoCanary(response: request.Response): void {
  expect(JSON.stringify(response.body)).not.toContain(CANARY_FRAGMENT);
  expect(JSON.stringify(response.headers)).not.toContain(CANARY_FRAGMENT);
}

/**
 * Registers the enabled-type leak check: after every test, no stored row's
 * `metadata` or `secretHint` carries a canary or the full token.
 * Call it right after `useIntegrationsTestApp({ oauthApp: true })`.
 * @param {IntegrationsTestContext} ctx - The live context.
 * @returns {void}
 */
export function useOauthAppLeakChecks(ctx: IntegrationsTestContext): void {
  afterEach(() => {
    expect(JSON.stringify(ctx.repo.rows.map((row) => [row.metadata, row.secretHint]))).not.toMatch(/CANARYcanary|e5f6.+e5f6/);
  });
}

/**
 * Seeds an active, encrypted `oauth_app` row for the owner.
 * @param {IntegrationsTestContext} ctx - The context.
 * @returns {Promise<string>} The row's uuid.
 */
export async function seedOauthAppRow(ctx: IntegrationsTestContext): Promise<string> {
  const encryption = ctx.app.get(IntegrationsEncryptionService);
  const uuid = randomUUID();
  const sealed = encryption.encrypt(new Secret({ token: CANARY_OAUTH_TOKEN }), { uuid, type: 'oauth_app' });

  await ctx.repo.save(ctx.repo.create({
    uuid,
    userId: ctx.userRepo.rows[0].id,
    provider: 'github',
    type: 'oauth_app',
    label: 'Old',
    labelNormalized: 'old',
    status: 'active',
    statusReason: null,
    githubLogin: 'octocat',
    expiresAt: null,
    lastTestedAt: null,
    lastTestResult: null,
    metadata: { scopes: ['repo'], clientId: TEST_OAUTH_CLIENT_ID },
    secretHint: 'gho_…e5f6',
    secretKeyId: sealed.keyId,
    secretIv: sealed.iv,
    secretAuthTag: sealed.authTag,
    secretCiphertext: sealed.ciphertext,
  }));

  return uuid;
}
