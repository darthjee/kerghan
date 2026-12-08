import { DefaultUserSettings } from '../default-user.config.js';
import { DefaultUserService } from '../default-user.service.js';
import {
  createDefaultUserServiceHarness,
  DefaultUserRepo,
  DefaultUserServiceHarness,
  DefaultUserTokenServiceDouble,
} from './support/default-user-service-harness.js';

describe('DefaultUserService', () => {
  let userRepo: DefaultUserRepo;
  let tokenService: DefaultUserTokenServiceDouble;
  let buildService: DefaultUserServiceHarness['buildService'];

  beforeEach(() => {
    ({ userRepo, tokenService, buildService } = createDefaultUserServiceHarness());
  });

  describe('autoLogin', () => {
    const bootedService = async (overrides: Partial<DefaultUserSettings> = {}): Promise<DefaultUserService> => {
      const service = buildService({ alwaysAuthenticated: true, ...overrides });

      await service.onApplicationBootstrap();

      return service;
    };

    it('issues a regular (non-persistent) session for the default user from an allowed IP', async () => {
      const service = await bootedService();

      const result = await service.autoLogin('127.0.0.1');

      const [user] = userRepo.rows;
      expect(tokenService.issueTokens).toHaveBeenCalledTimes(1);
      expect(tokenService.issueTokens).toHaveBeenCalledWith(user, false);
      expect(result).toMatchObject({ user, accessToken: 'access', refreshToken: 'refresh' });
    });

    it('accepts an IPv4-mapped loopback address', async () => {
      const service = await bootedService();

      await expect(service.autoLogin('::ffff:127.0.0.1')).resolves.not.toBeNull();
    });

    it('accepts an IP inside a configured range', async () => {
      const service = await bootedService({ allowedIps: ['10.0.0.0/8'] });

      await expect(service.autoLogin('10.1.2.3')).resolves.not.toBeNull();
    });

    it.each(['10.0.0.1', '', 'not-an-ip'])('returns null for the disallowed IP %p', async (ip) => {
      const service = await bootedService();

      await expect(service.autoLogin(ip)).resolves.toBeNull();
      expect(tokenService.issueTokens).not.toHaveBeenCalled();
    });

    it('returns null when always-authenticated is off', async () => {
      const service = buildService();
      await service.onApplicationBootstrap();

      await expect(service.autoLogin('127.0.0.1')).resolves.toBeNull();
      expect(tokenService.issueTokens).not.toHaveBeenCalled();
    });

    it('returns null when boot sync recorded no id', async () => {
      const service = buildService({ alwaysAuthenticated: true });

      await expect(service.autoLogin('127.0.0.1')).resolves.toBeNull();
      expect(tokenService.issueTokens).not.toHaveBeenCalled();
    });

    it('returns null when the default user row is gone', async () => {
      const service = await bootedService();
      userRepo.rows.splice(0, userRepo.rows.length);

      await expect(service.autoLogin('127.0.0.1')).resolves.toBeNull();
      expect(tokenService.issueTokens).not.toHaveBeenCalled();
    });

    it('never revokes anything', async () => {
      const service = await bootedService();

      await service.autoLogin('127.0.0.1');

      expect(tokenService.revokeUserTokens).not.toHaveBeenCalled();
    });
  });
});
