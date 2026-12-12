import type { Response } from 'express';
import { defaultConfigService, useAuthControllerHarness } from './support/auth-controller-harness.js';

// Unit-level coverage for `AuthController`'s `ConfigService`-backed
// access-token cookie `maxAge`, independent of the e2e spec's real
// `INestApplication` — kept lightweight since the only behavior under test
// here is the DI wiring/default-fallback, not the full HTTP stack.
describe('AuthController', () => {
  const harness = useAuthControllerHarness();

  describe('access-token cookie maxAge', () => {
    describe('when KERGHAN_ACCESS_TOKEN_TTL_MS is unset', () => {
      it('defaults to 900000ms (15 minutes)', async () => {
        const configService = defaultConfigService();
        const controller = harness.buildController({ configService });

        await controller.login({ username: 'darthjee', password: 'my-password' }, harness.res as unknown as Response);

        expect(configService.get).toHaveBeenCalledWith('KERGHAN_ACCESS_TOKEN_TTL_MS', 900000);
        expect(harness.res.cookie).toHaveBeenCalledWith(
          'access_token',
          'signed-access-token',
          expect.objectContaining({ maxAge: 900000 }),
        );
      });
    });

    describe('when KERGHAN_ACCESS_TOKEN_TTL_MS is set', () => {
      it('uses the configured value', async () => {
        const configService = { get: jest.fn().mockReturnValue(3_600_000) };
        const controller = harness.buildController({ configService });

        await controller.login({ username: 'darthjee', password: 'my-password' }, harness.res as unknown as Response);

        expect(harness.res.cookie).toHaveBeenCalledWith(
          'access_token',
          'signed-access-token',
          expect.objectContaining({ maxAge: 3_600_000 }),
        );
      });
    });
  });

  describe('POST /auth/login.json', () => {
    it('sets the refresh_token and logged_in cookies and leaves refreshToken out of the body', async () => {
      const controller = harness.buildController();

      const body = await controller.login(
        { username: 'darthjee', password: 'my-password' },
        harness.res as unknown as Response,
      );

      expect(body).toEqual({ user: { id: 1, username: 'darthjee', email: 'darthjee@example.com', isAdmin: false } });
      expect(harness.res.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'a-refresh-token',
        expect.objectContaining({ httpOnly: true, secure: true, sameSite: 'strict', path: '/auth' }),
      );
      expect(harness.res.cookie).toHaveBeenCalledWith(
        'logged_in',
        '1',
        expect.objectContaining({ httpOnly: false, secure: true, sameSite: 'strict', path: '/' }),
      );
    });
  });
});
