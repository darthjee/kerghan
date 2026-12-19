import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { DefaultUserService } from '../../auth/default-user.service.js';
import { IssuesSyncBootstrap } from '../../issues/issues-sync.bootstrap.js';
import { WorkersService } from '../../workers/workers.service.js';
import { IntegrationsKeysModule } from '../cli/integrations-keys.module.js';
import { Integration } from '../entities/integration.entity.js';
import { IntegrationsKeyRotationService } from '../integrations-key-rotation.service.js';
import { INTEGRATIONS_KEY_DEV_PLACEHOLDER, INTEGRATIONS_KEY_VAR } from '../integrations-key.js';

// Boots `IntegrationsKeysModule` with the MySQL connection replaced by a fake
// data source, then checks which providers exist: the boot hooks of the full
// app (worker engine, issue sync enqueue, default user sync) must not be there.
describe('IntegrationsKeysModule', () => {
  const originalKey = process.env[INTEGRATIONS_KEY_VAR];

  async function compile() {
    const dataSource = {
      isInitialized: true,
      entityMetadatas: [],
      options: {},
      getRepository: jest.fn(() => ({})),
      destroy: jest.fn(),
    };
    const moduleRef = await Test.createTestingModule({ imports: [IntegrationsKeysModule] })
      .overrideProvider(getDataSourceToken())
      .useValue(dataSource)
      .compile();

    return { moduleRef, dataSource };
  }

  beforeEach(() => {
    process.env[INTEGRATIONS_KEY_VAR] = INTEGRATIONS_KEY_DEV_PLACEHOLDER;
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env[INTEGRATIONS_KEY_VAR];
    } else {
      process.env[INTEGRATIONS_KEY_VAR] = originalKey;
    }
  });

  it('provides the rotation service wired to the Integration repository', async () => {
    const { moduleRef, dataSource } = await compile();

    expect(moduleRef.get(IntegrationsKeyRotationService)).toBeInstanceOf(IntegrationsKeyRotationService);
    expect(dataSource.getRepository).toHaveBeenCalledWith(Integration);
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

  it.each([
    ['blank', '   ', 'is missing or blank'],
    ['malformed', 'not-a-valid-key!', 'must be valid base64'],
  ])('fails to compile with a %s key, naming the variable and not the value', async (_name, value, problem) => {
    process.env[INTEGRATIONS_KEY_VAR] = value;

    const error = await compile().then(() => undefined, (err: unknown) => err);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain(INTEGRATIONS_KEY_VAR);
    expect((error as Error).message).toContain(problem);
    expect((error as Error).message).not.toContain(value);
  });
});
