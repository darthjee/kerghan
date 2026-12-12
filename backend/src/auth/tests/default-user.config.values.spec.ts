import { DEFAULT_USER_PASSWORD as SECRET } from './support/default-user-service-harness.js';
import { VALID, build } from './support/default-user-config.js';

describe('DefaultUserConfig', () => {
  describe('isEnabled', () => {
    it.each([
      [undefined, undefined, false],
      ['true', undefined, true],
      [undefined, 'true', true],
      ['true', 'true', true],
    ])('ENABLED=%s ALWAYS_AUTHENTICATED=%s -> %s', (enabled, always, expected) => {
      const config = build({
        ...VALID,
        KERGHAN_DEFAULT_USER_ENABLED: enabled,
        KERGHAN_DEFAULT_USER_ALWAYS_AUTHENTICATED: always,
      });

      expect(config.isEnabled()).toBe(expected);
      expect(config.isAlwaysAuthenticated()).toBe(always === 'true');
    });

    it.each(['TRUE', '1', 'yes', '', ' true', 'true ', undefined])(
      'treats flag value %p as off',
      (value) => {
        const config = build({
          ...VALID,
          KERGHAN_DEFAULT_USER_ENABLED: value,
          KERGHAN_DEFAULT_USER_ALWAYS_AUTHENTICATED: value,
          KERGHAN_DEFAULT_USER_ADMIN: value,
        });

        expect(config.isEnabled()).toBe(false);
        expect(config.isAlwaysAuthenticated()).toBe(false);
        expect(config.isAdmin()).toBe(false);
      },
    );
  });

  describe('values', () => {
    it('exposes the configured values', () => {
      const config = build({ ...VALID, KERGHAN_DEFAULT_USER_ADMIN: 'true' });

      expect(config.username()).toBe('admin');
      expect(config.email()).toBe('admin@kerghan.local');
      expect(config.password()).toBe(SECRET);
      expect(config.isAdmin()).toBe(true);
    });

    it('defaults isAdmin to false when ADMIN is unset', () => {
      expect(build(VALID).isAdmin()).toBe(false);
    });

    it('trims username and email but keeps the password verbatim', () => {
      const config = build({
        ...VALID,
        KERGHAN_DEFAULT_USER_USERNAME: '  admin \t',
        KERGHAN_DEFAULT_USER_EMAIL: ' admin@kerghan.local ',
        KERGHAN_DEFAULT_USER_PASSWORD: `  ${SECRET} `,
      });

      expect(config.username()).toBe('admin');
      expect(config.email()).toBe('admin@kerghan.local');
      expect(config.password()).toBe(`  ${SECRET} `);
    });
  });
});
