import { ConflictException } from '@nestjs/common';
import { ErrorCodes } from '../../core/error-codes.js';
import { DEFAULT_USER_MANAGED_MESSAGE, DefaultUserService } from '../default-user.service.js';
import {
  createDefaultUserServiceHarness,
  DefaultUserRepo,
  DefaultUserServiceHarness,
} from './support/default-user-service-harness.js';

describe('DefaultUserService', () => {
  let userRepo: DefaultUserRepo;
  let buildService: DefaultUserServiceHarness['buildService'];

  beforeEach(() => {
    ({ userRepo, buildService } = createDefaultUserServiceHarness());
  });

  describe('isDefaultUser', () => {
    it('is false before boot sync recorded an id', () => {
      expect(buildService().isDefaultUser(1)).toBe(false);
    });
  });

  describe('assertNotDefaultUser', () => {
    let service: DefaultUserService;
    let defaultId: number;

    beforeEach(async () => {
      service = buildService();
      await service.onApplicationBootstrap();
      defaultId = userRepo.rows[0].id;
    });

    it('throws 409 DEFAULT_USER_MANAGED for the default user', () => {
      expect.assertions(3);

      try {
        service.assertNotDefaultUser(defaultId);
      } catch (error) {
        expect(error).toBeInstanceOf(ConflictException);
        expect((error as ConflictException).getStatus()).toBe(409);
        expect((error as ConflictException).getResponse()).toEqual({
          code: ErrorCodes.DEFAULT_USER_MANAGED,
          message: DEFAULT_USER_MANAGED_MESSAGE,
        });
      }
    });

    it('does not throw for another user', () => {
      expect(() => service.assertNotDefaultUser(defaultId + 1)).not.toThrow();
    });
  });
});
