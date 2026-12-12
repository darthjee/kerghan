import type { Response } from 'express';
import { requestWith, useAuthControllerHarness } from './support/auth-controller-harness.js';

describe('AuthController', () => {
  const harness = useAuthControllerHarness();

  describe('POST /auth/status.json', () => {
    describe('client IP resolution', () => {
      beforeEach(() => {
        harness.authService.status.mockResolvedValue({ loggedIn: false, isAdmin: false });
      });

      it('uses the trusted-boundary X-Forwarded-For hop, ignoring forged hops further left', async () => {
        const req = requestWith({}, { headers: { 'x-forwarded-for': '127.0.0.1, 203.0.113.9' } });

        await harness.buildController().status(req, harness.res as unknown as Response);

        expect(harness.authService.status).toHaveBeenCalledWith(undefined, '203.0.113.9');
      });

      it('honors KERGHAN_TRUSTED_PROXY_HOPS', async () => {
        const configService = { get: jest.fn((key: string) => (key === 'KERGHAN_TRUSTED_PROXY_HOPS' ? '2' : undefined)) };
        const req = requestWith({}, { headers: { 'x-forwarded-for': '198.51.100.1, 10.0.0.5, 203.0.113.9' } });

        await harness.buildController({ configService }).status(req, harness.res as unknown as Response);

        expect(harness.authService.status).toHaveBeenCalledWith(undefined, '10.0.0.5');
      });

      it.each(['abc', '', '-1', '1.5'])(
        'falls back to the default hop count for an invalid KERGHAN_TRUSTED_PROXY_HOPS (%p), never the leftmost hop',
        async (raw) => {
          const configService = { get: jest.fn((key: string) => (key === 'KERGHAN_TRUSTED_PROXY_HOPS' ? raw : undefined)) };
          const req = requestWith({}, { headers: { 'x-forwarded-for': '127.0.0.1, 203.0.113.9' } });

          await harness.buildController({ configService }).status(req, harness.res as unknown as Response);

          expect(harness.authService.status).toHaveBeenCalledWith(undefined, '203.0.113.9');
        },
      );
    });
  });
});
