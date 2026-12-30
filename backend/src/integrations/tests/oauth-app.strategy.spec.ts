import { HttpException } from '@nestjs/common';
import { InvalidMetadataError } from '../integration-errors.js';
import { Secret } from '../secret.js';
import { CANARY_OAUTH_TOKEN } from './support/fake-github-client.js';
import {
  buildStrategy,
  CLIENT_ID,
  StrategyHarness,
  useOauthAppStrategy,
} from './support/oauth-app-strategy-harness.js';
import type { IntegrationTypeStrategy } from '../types/integration-type-strategy.js';

describe('OauthAppStrategy', () => {
  let built: StrategyHarness;

  useOauthAppStrategy((h) => {
    built = h;
  }, () => built);

  it('is the redirect-only oauth_app type', () => {
    expect(built.strategy.type).toBe('oauth_app');
    expect(built.strategy.flows).toEqual({ credentialPaste: false, redirect: true });
  });

  it('is enabled only with the server config', () => {
    expect(built.strategy.isEnabled()).toBe(true);
    expect(buildStrategy({ enabled: false }).strategy.isEnabled()).toBe(false);
  });

  it('rejects a pasted credential', () => {
    const strategy: IntegrationTypeStrategy = built.strategy;

    expect(() => strategy.parseCredential({ token: CANARY_OAUTH_TOKEN })).toThrow(HttpException);
  });

  describe('parseSecretPayload', () => {
    it('accepts { token: gho_… }', () => {
      expect(built.strategy.parseSecretPayload(new Secret({ token: CANARY_OAUTH_TOKEN }))?.reveal())
        .toEqual({ token: CANARY_OAUTH_TOKEN });
    });

    it.each([
      ['a non-object', 'gho_x'],
      ['null', null],
      ['an array', [CANARY_OAUTH_TOKEN]],
      ['another prefix', { token: 'ghp_abcd' }],
      ['the bare prefix', { token: 'gho_' }],
      ['a non-string token', { token: 42 }],
      ['an extra key', { token: CANARY_OAUTH_TOKEN, refresh: 'x' }],
    ])('rejects %s', (_label, payload) => {
      expect(built.strategy.parseSecretPayload(new Secret(payload))).toBeNull();
    });
  });

  describe('describeMetadata', () => {
    it('accepts the valid shape, sorting and de-duplicating the scopes', () => {
      expect(built.strategy.describeMetadata({ scopes: ['repo', 'gist', 'repo'], clientId: CLIENT_ID }))
        .toEqual({ scopes: ['gist', 'repo'], clientId: CLIENT_ID });
    });

    it.each([
      ['a non-object', 'x'],
      ['an array', []],
      ['an extra key', { scopes: ['repo'], clientId: CLIENT_ID, token: 'x' }],
      ['a missing clientId', { scopes: ['repo'] }],
      ['a missing scopes', { clientId: CLIENT_ID }],
      ['non-array scopes', { scopes: 'repo', clientId: CLIENT_ID }],
      ['a non-string scope', { scopes: [1], clientId: CLIENT_ID }],
      ['an empty scope', { scopes: [''], clientId: CLIENT_ID }],
      ['a too long scope', { scopes: ['a'.repeat(65)], clientId: CLIENT_ID }],
      ['too many scopes', { scopes: Array.from({ length: 51 }, (_v, index) => `s${index}`), clientId: CLIENT_ID }],
      ['a non-string clientId', { scopes: ['repo'], clientId: 1 }],
      ['a malformed clientId', { scopes: ['repo'], clientId: 'bad id' }],
    ])('rejects %s', (_label, metadata) => {
      expect(() => built.strategy.describeMetadata(metadata)).toThrow(InvalidMetadataError);
    });
  });

  it('masks as gho_… plus the last 4 characters', () => {
    expect(built.strategy.mask(new Secret({ token: CANARY_OAUTH_TOKEN }))).toBe('gho_…e5f6');
  });
});
