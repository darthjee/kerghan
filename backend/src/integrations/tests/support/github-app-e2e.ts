import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import request from 'supertest';
import { call, IntegrationsTestContext } from './build-integrations-test-app.js';
import { githubAppExchangeResponse } from './fake-github-client.js';
import { CANARY_CODE } from './github-app-flow-helpers.js';
import { githubAppTestKey } from './github-app-test-key.js';
import { CANARY_FRAGMENT } from './integrations-harness.js';
import type { ConsoleSpies } from '../../../core/tests/console-spies.test-support.js';
import type { Integration } from '../../entities/integration.entity.js';
import { IntegrationsEncryptionService } from '../../integrations-encryption.service.js';
import { Secret } from '../../secret.js';

export { CANARY_CODE };

/** The GitHub App start route. */
export const START = '/integrations/github_app/start.json';
/** The GitHub App callback route. */
export const CALLBACK = '/integrations/github_app/callback.json';
/** The GitHub App installation-selection route. */
export const SELECT = '/integrations/github_app/select.json';
/** A well-formed uuid no row has. */
export const MISSING = '00000000-0000-4000-8000-000000000000';
/** A well-formed, unknown `state` that must never leak anywhere. */
export const CANARY_STATE = `${MISSING}.CANARYcanarySTATE${'0'.repeat(26)}`;
/** The install-callback query fields of the default installation. */
export const INSTALL = { installationId: 12345678, setupAction: 'install' };

/**
 * POSTs a body to a GitHub App route.
 * @param {IntegrationsTestContext} ctx - The context.
 * @param {string} path - The route.
 * @param {string | undefined} cookie - The caller's cookie.
 * @param {object} body - The body.
 * @returns {request.Test} The pending request.
 */
export function post(ctx: IntegrationsTestContext, path: string, cookie: string | undefined, body: object): request.Test {
  return call(ctx.app, 'post', path, cookie).send(body);
}

/**
 * Clears the fake client, keeping the GitHub App's `ghu_` exchange default.
 * @param {IntegrationsTestContext} ctx - The context.
 */
export function resetGithub(ctx: IntegrationsTestContext): void {
  ctx.github.reset();
  ctx.github.exchangeRespondByDefault(githubAppExchangeResponse());
}

/**
 * Starts a flow as a user and returns its `state`.
 * @param {IntegrationsTestContext} ctx - The context.
 * @param {object} body - The start body.
 * @param {string} [cookie] - The caller's cookie (the owner by default).
 * @returns {Promise<string>} The `state`.
 */
export async function startState(ctx: IntegrationsTestContext, body: object, cookie = ctx.owner): Promise<string> {
  const response = await post(ctx, START, cookie, body).expect(200);

  return new URL(response.body.redirectUrl).searchParams.get('state') as string;
}

/**
 * Connects a `github_app` integration as the owner, through start and callback.
 * @param {IntegrationsTestContext} ctx - The context.
 * @param {string} [label] - The label.
 * @returns {Promise<string>} The integration's id.
 */
export async function connect(ctx: IntegrationsTestContext, label = 'Work'): Promise<string> {
  const state = await startState(ctx, { label });
  const response = await post(ctx, CALLBACK, ctx.owner, { code: CANARY_CODE, state, ...INSTALL }).expect(201);

  resetGithub(ctx);

  return response.body.id;
}

/**
 * Asserts a response carries no canary, JWT or key material.
 * @param {request.Response} response - The response.
 */
export function expectNoSecrets(response: request.Response): void {
  const text = `${JSON.stringify(response.body)} ${JSON.stringify(response.headers)}`;

  expect(text).not.toContain(CANARY_FRAGMENT);
  expect(text).not.toContain('eyJ');
  expect(text).not.toContain(githubAppTestKey().base64Pem.slice(0, 40));
}

/**
 * Reads the owner's failed-attempt count from the credential abuse guard.
 * @param {IntegrationsTestContext} ctx - The context.
 * @returns {number} The owner's failed attempts (0 when none recorded).
 */
export const failuresOf = (ctx: IntegrationsTestContext): number => ctx.guard.state.get(ctx.userRepo.rows[0].id)?.failedAttempts ?? 0;

/**
 * Registers the enabled-app leak check: after every test, no JWT or private
 * key reached a log line, and no canary reached a stored row or state.
 * Call it right after `useIntegrationsTestApp({ githubApp: true })`.
 * @param {IntegrationsTestContext} ctx - The live context.
 * @param {ConsoleSpies} spies - The console spies.
 */
export function useGithubAppLeakChecks(ctx: IntegrationsTestContext, spies: ConsoleSpies): void {
  afterEach(() => {
    const logged = inspect(Object.values(spies).flatMap((spy) => spy.mock.calls), { depth: 10 });

    expect(logged).not.toContain('eyJ');
    expect(logged).not.toContain('PRIVATE KEY');
    expect(JSON.stringify(ctx.repo.rows.map((row) => [row.metadata, row.secretHint]))).not.toContain(CANARY_FRAGMENT);
    expect(JSON.stringify(ctx.githubAppStates.rows)).not.toContain(CANARY_FRAGMENT);
  });
}

/**
 * Seeds an active, encrypted `github_app` row for the owner.
 * @param {IntegrationsTestContext} ctx - The context.
 * @param {Partial<Integration>} [overrides] - Column overrides.
 * @returns {Promise<string>} The row's uuid.
 */
export async function seedGithubAppRow(ctx: IntegrationsTestContext, overrides: Partial<Integration> = {}): Promise<string> {
  const encryption = ctx.app.get(IntegrationsEncryptionService);
  const uuid = randomUUID();
  const sealed = encryption.encrypt(new Secret({ installationId: 12345678 }), { uuid, type: 'github_app' });

  await ctx.repo.save(ctx.repo.create({
    uuid,
    userId: ctx.userRepo.rows[0].id,
    provider: 'github',
    type: 'github_app',
    label: 'Old',
    labelNormalized: 'old',
    status: 'active',
    statusReason: null,
    githubLogin: 'acme',
    expiresAt: null,
    lastTestedAt: null,
    lastTestResult: null,
    metadata: {
      installationId: 12345678,
      appId: 123456,
      accountLogin: 'acme',
      accountType: 'Organization',
      repositorySelection: 'selected',
      permissions: { issues: 'read', metadata: 'read' },
      verifiedBy: 'octocat',
    },
    secretHint: 'installation …5678',
    secretKeyId: sealed.keyId,
    secretIv: sealed.iv,
    secretAuthTag: sealed.authTag,
    secretCiphertext: sealed.ciphertext,
    ...overrides,
  }));

  return uuid;
}
