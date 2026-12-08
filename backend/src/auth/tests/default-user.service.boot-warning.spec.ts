import { AUTOMATIC_LOGIN_WARNING } from '../default-user.service.js';
import {
  createDefaultUserServiceHarness,
  DEFAULT_USER_PASSWORD,
  DefaultUserLoggerDouble,
  DefaultUserRepo,
  DefaultUserServiceHarness,
} from './support/default-user-service-harness.js';

describe('DefaultUserService', () => {
  let userRepo: DefaultUserRepo;
  let logger: DefaultUserLoggerDouble;
  let buildService: DefaultUserServiceHarness['buildService'];

  beforeEach(() => {
    ({ userRepo, logger, buildService } = createDefaultUserServiceHarness());
  });

  describe('boot warning', () => {
    const allLogLines = (): string => JSON.stringify([...logger.info.mock.calls, ...logger.warn.mock.calls]);

    it('is not logged when always-authenticated is off', async () => {
      await buildService().onApplicationBootstrap();

      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('names the username and the loopback default allowlist when none is configured', async () => {
      await buildService({ alwaysAuthenticated: true }).onApplicationBootstrap();

      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(logger.warn).toHaveBeenCalledWith(AUTOMATIC_LOGIN_WARNING, {
        context: 'DefaultUserService',
        username: 'admin',
        allowedIps: ['127.0.0.1', '::1'],
      });
    });

    it('names the configured allowlist', async () => {
      await buildService({ alwaysAuthenticated: true, allowedIps: ['10.0.0.0/8', '203.0.113.7'] })
        .onApplicationBootstrap();

      expect(logger.warn.mock.calls[0][1]).toMatchObject({ allowedIps: ['10.0.0.0/8', '203.0.113.7'] });
    });

    it('never includes the password in any log line', async () => {
      await buildService({ alwaysAuthenticated: true }).onApplicationBootstrap();

      expect(allLogLines()).not.toContain(DEFAULT_USER_PASSWORD);
    });

    it('is logged after the sync on every boot', async () => {
      await buildService({ alwaysAuthenticated: true }).onApplicationBootstrap();
      await buildService({ alwaysAuthenticated: true }).onApplicationBootstrap();

      expect(logger.warn).toHaveBeenCalledTimes(2);
      expect(userRepo.rows).toHaveLength(1);
    });
  });
});
