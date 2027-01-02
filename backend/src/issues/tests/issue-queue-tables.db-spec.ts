import { randomUUID } from 'node:crypto';
import { IssueQueueEntry } from '../entities/issue-queue-entry.entity.js';
import { IssueQueue } from '../entities/issue-queue.entity.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from './support/issues-db-harness.js';
import { SEED_TIME } from './support/issues-seeds.js';
import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';

const DUPLICATE = { code: 'ER_DUP_ENTRY' };

describe('Issue queue tables (real MySQL)', () => {
  let harness: IssuesDbHarness;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
  });

  afterAll(() => harness.close());

  function insertQueue(userId: number, name: string, uuid: string = randomUUID()): Promise<unknown> {
    return harness.ds.getRepository(IssueQueue).insert({ uuid, userId, name, createdAt: SEED_TIME, updatedAt: SEED_TIME });
  }

  function insertEntry(queueId: number, issueId: number, position: number): Promise<unknown> {
    return harness.ds.getRepository(IssueQueueEntry).insert({ queueId, issueId, position, createdAt: SEED_TIME });
  }

  it('rejects a second queue with the same uuid', async () => {
    const userId = await seedUser(harness.ds, 'owner');
    const uuid = randomUUID();

    await insertQueue(userId, 'first', uuid);

    await expect(insertQueue(userId, 'second', uuid)).rejects.toMatchObject(DUPLICATE);
  });

  it('rejects a name differing only by case or accents for the same user only', async () => {
    const userId = await seedUser(harness.ds, 'owner');

    await insertQueue(userId, 'Café');

    await expect(insertQueue(userId, 'CAFÉ')).rejects.toMatchObject(DUPLICATE);
    await expect(insertQueue(userId, 'cafe')).rejects.toMatchObject(DUPLICATE);
    await expect(insertQueue(harness.intruder.userId, 'Café')).resolves.toBeDefined();
  });

  it('keeps an issue once per queue, and one entry per position', async () => {
    await insertEntry(1, 10, 1);

    await expect(insertEntry(1, 10, 2)).rejects.toMatchObject(DUPLICATE);
    await expect(insertEntry(1, 11, 1)).rejects.toMatchObject(DUPLICATE);
    await expect(insertEntry(2, 10, 1)).resolves.toBeDefined();
  });
});
