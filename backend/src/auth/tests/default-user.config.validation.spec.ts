import { BlockList } from 'node:net';
import { PASSWORD_MIN_LENGTH } from '../password-rules.js';
import { VALID, allowlist, build, errorOf } from './support/default-user-config.js';
import { DEFAULT_USER_PASSWORD as SECRET } from './support/default-user-service-harness.js';

describe('DefaultUserConfig', () => {
  describe('validation when enabled', () => {
    it.each([
      'KERGHAN_DEFAULT_USER_USERNAME',
      'KERGHAN_DEFAULT_USER_EMAIL',
      'KERGHAN_DEFAULT_USER_PASSWORD',
    ])('throws naming %s when it is missing', (name) => {
      expect(() => build({ ...VALID, [name]: undefined })).toThrow(name);
    });

    it.each([
      'KERGHAN_DEFAULT_USER_USERNAME',
      'KERGHAN_DEFAULT_USER_EMAIL',
    ])('throws naming %s when it is only whitespace', (name) => {
      expect(() => build({ ...VALID, [name]: '   ' })).toThrow(name);
    });

    it('throws naming KERGHAN_DEFAULT_USER_PASSWORD when it is empty', () => {
      expect(() => build({ ...VALID, KERGHAN_DEFAULT_USER_PASSWORD: '' }))
        .toThrow('KERGHAN_DEFAULT_USER_PASSWORD');
    });

    it('validates when only ALWAYS_AUTHENTICATED is on', () => {
      expect(() => build({ KERGHAN_DEFAULT_USER_ALWAYS_AUTHENTICATED: 'true' }))
        .toThrow('KERGHAN_DEFAULT_USER_USERNAME');
    });

    it('names every problem in a single error', () => {
      const error = errorOf({
        KERGHAN_DEFAULT_USER_ENABLED: 'true',
        KERGHAN_DEFAULT_USER_EMAIL: 'not-an-email',
        KERGHAN_DEFAULT_USER_ALLOWED_IPS: 'abc',
      });

      expect(error.message).toMatch(/^default-user: /);
      expect(error.message).toContain('KERGHAN_DEFAULT_USER_USERNAME');
      expect(error.message).toContain('KERGHAN_DEFAULT_USER_EMAIL (not a valid email)');
      expect(error.message).toContain('KERGHAN_DEFAULT_USER_PASSWORD');
      expect(error.message).toContain('"abc"');
    });

    it('throws on an invalid email', () => {
      expect(() => build({ ...VALID, KERGHAN_DEFAULT_USER_EMAIL: 'not-an-email' }))
        .toThrow('KERGHAN_DEFAULT_USER_EMAIL (not a valid email)');
    });

    it('throws on a password shorter than PASSWORD_MIN_LENGTH', () => {
      const short = 'x'.repeat(PASSWORD_MIN_LENGTH - 1);

      expect(() => build({ ...VALID, KERGHAN_DEFAULT_USER_PASSWORD: short }))
        .toThrow(`KERGHAN_DEFAULT_USER_PASSWORD (shorter than ${PASSWORD_MIN_LENGTH} characters)`);
    });

    it('accepts a password of exactly PASSWORD_MIN_LENGTH', () => {
      const exact = 'x'.repeat(PASSWORD_MIN_LENGTH);

      expect(build({ ...VALID, KERGHAN_DEFAULT_USER_PASSWORD: exact }).password()).toBe(exact);
    });

    it.each(['300.1.1.1', '10.0.0.0/33', '::1/129', 'abc', '10.0.0.0/x', '10.0.0.0/8/8', '10.0.0.0/'])(
      'throws naming the malformed ALLOWED_IPS entry %p',
      (entry) => {
        expect(() => allowlist(`127.0.0.1, ${entry}`))
          .toThrow(`KERGHAN_DEFAULT_USER_ALLOWED_IPS (malformed entry "${entry}")`);
      },
    );

    it.each(['fe80::1%eth0', 'fe80::%eth0/64', 'fe80::1%25eth0'])(
      'reports the zone-ID entry %p as malformed in the single boot error',
      (entry) => {
        const error = errorOf({
          ...VALID,
          KERGHAN_DEFAULT_USER_EMAIL: 'bad',
          KERGHAN_DEFAULT_USER_ALLOWED_IPS: `127.0.0.1, ${entry}`,
        });

        expect(error.message).toBe(
          'default-user: the default user is enabled but the following are missing/invalid: '
          + 'KERGHAN_DEFAULT_USER_EMAIL (not a valid email), '
          + `KERGHAN_DEFAULT_USER_ALLOWED_IPS (malformed entry "${entry}")`,
        );
      },
    );

    describe('when BlockList rejects a syntactically valid entry', () => {
      afterEach(() => jest.restoreAllMocks());

      it.each([
        ['addAddress', '10.0.0.1'],
        ['addSubnet', '10.0.0.0/8'],
      ] as const)('reports it as malformed (%s)', (method, entry) => {
        jest.spyOn(BlockList.prototype, method).mockImplementation(() => {
          throw new Error('rejected');
        });

        expect(() => allowlist(entry))
          .toThrow(`KERGHAN_DEFAULT_USER_ALLOWED_IPS (malformed entry "${entry}")`);
      });
    });

    it.each([
      ['a short password', { KERGHAN_DEFAULT_USER_PASSWORD: 'Zq9!x' }, 'Zq9!x'],
      ['an invalid email', { KERGHAN_DEFAULT_USER_EMAIL: 'bad' }, SECRET],
      ['a malformed allowlist', { KERGHAN_DEFAULT_USER_ALLOWED_IPS: 'nope' }, SECRET],
      ['the production guard', { STAGE: 'production', KERGHAN_DEFAULT_USER_ALWAYS_AUTHENTICATED: 'true' }, SECRET],
    ])('never includes the password in the error for %s', (_label, overrides, password) => {
      const error = errorOf({ ...VALID, ...overrides });

      expect(error.message).not.toContain(password);
    });
  });

  describe('when disabled', () => {
    it('requires nothing', () => {
      expect(() => build({})).not.toThrow();
    });

    it('does not validate values or ALLOWED_IPS', () => {
      const config = build({
        KERGHAN_DEFAULT_USER_EMAIL: 'not-an-email',
        KERGHAN_DEFAULT_USER_PASSWORD: 'short',
        KERGHAN_DEFAULT_USER_ALLOWED_IPS: 'abc,300.1.1.1',
      });

      expect(config.isEnabled()).toBe(false);
      expect(config.isIpAllowed('127.0.0.1')).toBe(true);
    });

    it.each(['fe80::1%eth0', 'fe80::%eth0/64'])(
      'does not throw on the zone-ID ALLOWED_IPS entry %p (falls back to loopback)',
      (entry) => {
        const values = { KERGHAN_DEFAULT_USER_ALLOWED_IPS: entry };

        expect(() => build(values)).not.toThrow();
        expect(build(values).isIpAllowed('fe80::1')).toBe(false);
        expect(build(values).isIpAllowed('::1')).toBe(true);
      },
    );

    it('does not throw when BlockList rejects an entry', () => {
      jest.spyOn(BlockList.prototype, 'addAddress').mockImplementationOnce(() => {
        throw new Error('rejected');
      });

      try {
        expect(() => build({ KERGHAN_DEFAULT_USER_ALLOWED_IPS: '10.0.0.1' })).not.toThrow();
      } finally {
        jest.restoreAllMocks();
      }
    });
  });

  describe('production guard', () => {
    const production = { ...VALID, STAGE: 'production', KERGHAN_DEFAULT_USER_ALWAYS_AUTHENTICATED: 'true' };

    it('throws naming ALLOW_IN_PRODUCTION when always-authenticated in production without it', () => {
      expect(() => build(production)).toThrow('KERGHAN_DEFAULT_USER_ALLOW_IN_PRODUCTION');
    });

    it('boots with ALLOW_IN_PRODUCTION=true', () => {
      const config = build({ ...production, KERGHAN_DEFAULT_USER_ALLOW_IN_PRODUCTION: 'true' });

      expect(config.isAlwaysAuthenticated()).toBe(true);
    });

    it('boots with ENABLED only in production without it', () => {
      expect(() => build({ ...VALID, STAGE: 'production' })).not.toThrow();
    });

    it('does not apply outside production', () => {
      expect(() => build({ ...production, STAGE: 'development' })).not.toThrow();
    });
  });
});
