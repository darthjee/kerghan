import { BadRequestException } from '@nestjs/common';
import { ErrorCodes } from '../../core/error-codes.js';
import { InvalidMetadataError } from '../integration-errors.js';
import { Secret } from '../secret.js';
import {
  CANARY_FRAGMENT,
  CLASSIC,
  FINE,
  expectNoCanary,
  thrownSync,
  usePatStrategy,
  view,
} from './support/pat-strategy-harness.js';
import type { PatStrategyHarness } from './support/pat-strategy-harness.js';
import type { IntegrationTypeStrategy } from '../types/integration-type-strategy.js';
import { parseScopes } from '../types/pat/pat-metadata.js';

describe('PatStrategy', () => {
  let h: PatStrategyHarness;

  usePatStrategy((x) => { h = x; }, () => h);

  it('is a credential-paste-only type', () => {
    expect(h.strategy.type).toBe('pat');
    expect(h.strategy.flows).toEqual({ credentialPaste: true, redirect: false });
  });

  describe('parseCredential', () => {
    it.each([
      ['a classic token', CLASSIC],
      ['a fine-grained token', FINE],
    ])('accepts %s', (_label, token) => {
      const secret = h.strategy.parseCredential({ token });

      expect(secret).toBeInstanceOf(Secret);
      expect(secret.reveal()).toEqual({ token });
    });

    it('trims surrounding whitespace', () => {
      expect(h.strategy.parseCredential({ token: `  ${CLASSIC}\n` }).reveal()).toEqual({ token: CLASSIC });
    });

    it.each([
      ['an oauth token prefix', { token: 'gho_CANARYcanary00000000000000000000' }, 'personal access token'],
      ['a legacy 40-hex token', { token: 'CANARYcanary0123456789abcdef0123456789ab' }, 'personal access token'],
      ['an empty token', { token: '   ' }, 'between 1 and 255'],
      ['a too long token', { token: `ghp_${CANARY_FRAGMENT}${'a'.repeat(250)}` }, 'between 1 and 255'],
      ['a bad character', { token: `ghp_${CANARY_FRAGMENT}-x` }, 'letters, digits and underscores'],
      ['a non-string token', { token: 1234 }, 'must be a string'],
      ['a missing token', {}, 'exactly one field'],
      ['an unknown credential field', { token: CLASSIC, extra: CANARY_FRAGMENT }, 'exactly one field'],
      ['a non-object credential', CLASSIC, 'must be an object'],
      ['an array credential', [CLASSIC], 'must be an object'],
      ['a null credential', null, 'must be an object'],
    ])('rejects %s with VALIDATION_FAILED, without echoing the value', (_label, raw, message) => {
      const error = thrownSync(() => h.strategy.parseCredential(raw));

      expect(error).toBeInstanceOf(BadRequestException);
      const response = (error as BadRequestException).getResponse() as { code: string; message: string[] };
      expect(response.code).toBe(ErrorCodes.VALIDATION_FAILED);
      expect(response.message.join(' ')).toContain(message);
      expectNoCanary(response);
      expect(error.message).not.toContain(CANARY_FRAGMENT);
    });
  });

  describe('parseSecretPayload', () => {
    it('accepts a { token } payload', () => {
      expect(h.strategy.parseSecretPayload(new Secret({ token: CLASSIC }))?.reveal()).toEqual({ token: CLASSIC });
    });

    it.each([
      ['a string', CLASSIC],
      ['an extra key', { token: CLASSIC, other: 1 }],
      ['a bad token', { token: 'nope' }],
      ['null', null],
    ])('answers null for %s', (_label, payload) => {
      expect(h.strategy.parseSecretPayload(new Secret(payload))).toBeNull();
    });
  });

  describe('describeMetadata', () => {
    it.each([
      [{ tokenKind: 'classic', scopes: ['repo'], permissionsVerified: true }],
      [{ tokenKind: 'classic', scopes: [], permissionsVerified: true }],
      [{ tokenKind: 'fine_grained', scopes: null, permissionsVerified: false }],
    ])('accepts %p', (metadata) => {
      expect(h.strategy.describeMetadata(metadata)).toEqual(metadata);
    });

    it.each([
      ['an extra key', { tokenKind: 'classic', scopes: ['repo'], permissionsVerified: true, token: 'x' }],
      ['a missing key', { tokenKind: 'classic', scopes: ['repo'] }],
      ['classic with null scopes', { tokenKind: 'classic', scopes: null, permissionsVerified: true }],
      ['classic unverified', { tokenKind: 'classic', scopes: ['repo'], permissionsVerified: false }],
      ['fine-grained with scopes', { tokenKind: 'fine_grained', scopes: ['repo'], permissionsVerified: false }],
      ['fine-grained verified', { tokenKind: 'fine_grained', scopes: null, permissionsVerified: true }],
      ['an unknown kind', { tokenKind: 'oauth', scopes: null, permissionsVerified: false }],
      ['a non-string scope', { tokenKind: 'classic', scopes: [1], permissionsVerified: true }],
      ['a string scopes', { tokenKind: 'classic', scopes: 'repo', permissionsVerified: true }],
      ['a non-boolean flag', { tokenKind: 'classic', scopes: ['repo'], permissionsVerified: 'yes' }],
      ['an array', []],
      ['null', null],
    ])('rejects %s', (_label, metadata) => {
      expect(() => h.strategy.describeMetadata(metadata)).toThrow(InvalidMetadataError);
    });
  });

  describe('scope parsing', () => {
    it('drops over-long entries and keeps at most 50 scopes', () => {
      const many = Array.from({ length: 60 }, (_, index) => `scope${String(index).padStart(2, '0')}`);

      expect(parseScopes(`${'x'.repeat(65)},repo`)).toEqual(['repo']);
      expect(parseScopes(many.join(','))).toHaveLength(50);
    });
  });

  describe('mask', () => {
    it.each([
      [CLASSIC, 'ghp_…a1b2'],
      [FINE, 'github_pat_…c3d4'],
    ])('masks %s', (token, hint) => {
      const masked = h.strategy.mask(new Secret({ token }));

      expect(masked).toBe(hint);
      expect(masked).not.toContain(CANARY_FRAGMENT);
      expect(masked.length).toBeLessThanOrEqual(64);
    });
  });

  describe('onDelete', () => {
    it.each([
      ['a decryptable row', new Secret({ token: CLASSIC })],
      ['an undecryptable row', null],
    ])('makes no GitHub call for %s', async (_label, secret) => {
      const strategy: IntegrationTypeStrategy = h.strategy;

      await expect(strategy.onDelete(secret, view())).resolves.toBeUndefined();
      expect(h.github.callCount).toBe(0);
    });
  });
});
