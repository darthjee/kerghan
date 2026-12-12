import { allowlist, build } from './support/default-user-config.js';

describe('DefaultUserConfig', () => {
  describe('isIpAllowed', () => {
    describe.each([
      ['unset', undefined],
      ['empty', ''],
      ['only commas and spaces', ' , ,'],
    ])('with ALLOWED_IPS %s', (_label, value) => {
      const config = allowlist(value);

      it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1', '::FFFF:127.0.0.1', ' 127.0.0.1 '])(
        'allows loopback %p',
        (ip) => {
          expect(config.isIpAllowed(ip)).toBe(true);
        },
      );

      it.each(['10.0.0.1', '127.0.0.2', '2001:db8::1'])('rejects %p', (ip) => {
        expect(config.isIpAllowed(ip)).toBe(false);
      });
    });

    describe('with single IPs and CIDRs', () => {
      const config = allowlist(' 203.0.113.7 ,,10.0.0.0/8, 2001:db8::/32 , fe80::1 ,');

      it.each([
        '203.0.113.7',
        '10.1.2.3',
        '10.255.255.255',
        '::ffff:10.1.2.3',
        '::ffff:203.0.113.7',
        '2001:db8::1',
        '2001:db8:ffff::1',
        'fe80::1',
      ])('allows %p', (ip) => {
        expect(config.isIpAllowed(ip)).toBe(true);
      });

      it.each([
        '203.0.113.8',
        '11.0.0.1',
        '127.0.0.1',
        '::1',
        '2001:db9::1',
        'fe80::2',
        '::ffff:11.0.0.1',
      ])('rejects %p', (ip) => {
        expect(config.isIpAllowed(ip)).toBe(false);
      });
    });

    it.each(['', 'abc', '300.1.1.1', '10.0.0.0/8', '::ffff:300.1.1.1'])(
      'returns false for the non-IP input %p',
      (ip) => {
        expect(allowlist('0.0.0.0/0').isIpAllowed(ip)).toBe(false);
      },
    );
  });

  describe('allowedIps', () => {
    it.each([
      ['unset', undefined],
      ['empty', ''],
      ['only commas and spaces', ' , ,'],
    ])('returns the loopback defaults with ALLOWED_IPS %s', (_label, value) => {
      expect(allowlist(value).allowedIps()).toEqual(['127.0.0.1', '::1']);
    });

    it('returns the configured entries, trimmed', () => {
      expect(allowlist(' 203.0.113.7 ,,10.0.0.0/8, 2001:db8::/32 ').allowedIps())
        .toEqual(['203.0.113.7', '10.0.0.0/8', '2001:db8::/32']);
    });

    it('skips malformed entries while disabled, as the allowlist itself does', () => {
      const config = build({ KERGHAN_DEFAULT_USER_ALLOWED_IPS: 'nope,10.0.0.1' });

      expect(config.allowedIps()).toEqual(['10.0.0.1']);
    });

    it('falls back to loopback when every entry is malformed while disabled', () => {
      const config = build({ KERGHAN_DEFAULT_USER_ALLOWED_IPS: 'nope' });

      expect(config.allowedIps()).toEqual(['127.0.0.1', '::1']);
    });

    it('returns a copy that cannot change the configuration', () => {
      const config = allowlist('10.0.0.1');

      config.allowedIps().push('0.0.0.0/0');

      expect(config.allowedIps()).toEqual(['10.0.0.1']);
    });
  });
});
