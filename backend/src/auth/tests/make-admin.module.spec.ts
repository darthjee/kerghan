import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { IssuesSyncBootstrap } from '../../issues/issues-sync.bootstrap.js';
import { WorkersService } from '../../workers/workers.service.js';
import { AdminPromotionService } from '../admin-promotion.service.js';
import { MakeAdminModule } from '../cli/make-admin.module.js';
import { DefaultUserService } from '../default-user.service.js';
import { User } from '../entities/user.entity.js';

// Boots `MakeAdminModule` with the MySQL connection replaced by a fake data
// source, then checks which providers exist: the boot hooks of the full app
// (worker engine, issue sync enqueue, default user sync) must not be there.
describe('MakeAdminModule', () => {
  async function compile() {
    const repository = { findOneBy: jest.fn(), update: jest.fn() };
    const dataSource = {
      isInitialized: true,
      entityMetadatas: [],
      options: {},
      getRepository: jest.fn(() => repository),
      destroy: jest.fn(),
    };
    const moduleRef = await Test.createTestingModule({ imports: [MakeAdminModule] })
      .overrideProvider(getDataSourceToken())
      .useValue(dataSource)
      .compile();

    return { moduleRef, dataSource };
  }

  it('provides the promotion service wired to the User repository', async () => {
    const { moduleRef, dataSource } = await compile();

    expect(moduleRef.get(AdminPromotionService)).toBeInstanceOf(AdminPromotionService);
    expect(dataSource.getRepository).toHaveBeenCalledWith(User);
    await moduleRef.close();
  });

  it.each([
    ['WorkersService', WorkersService],
    ['IssuesSyncBootstrap', IssuesSyncBootstrap],
    ['DefaultUserService', DefaultUserService],
  ])('has no %s', async (_name, token) => {
    const { moduleRef } = await compile();

    expect(() => moduleRef.get(token, { strict: false })).toThrow();
    await moduleRef.close();
  });
});
