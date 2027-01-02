import { randomUUID } from 'node:crypto';
import { IssueQueue } from '../entities/issue-queue.entity.js';
import { MAX_ENTRIES_PER_QUEUE, MAX_QUEUES_PER_USER } from '../issue-queue-limits.js';
import { IssueQueueWriter } from '../issue-queue-writer.js';
import { buildIssuesDbHarness, HARNESS_START, type IssuesDbHarness } from './support/issues-db-harness.js';
import { seedIssue, seedProject, SEED_TIME, type SeededIssue } from './support/issues-seeds.js';
import {
  dense, entriesOf, seedEntries, seedFillerEntries, seedIssues, seedQueue, type SeededQueue,
} from './support/queue-seeds.js';
import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';

describe('IssueQueueWriter (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let writer: IssueQueueWriter;
  let userId: number;
  let projectId: number;
  let queue: SeededQueue;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
    writer = harness.get(IssueQueueWriter);
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    userId = await seedUser(harness.ds, 'owner');
    projectId = (await seedProject(harness.ds, userId)).id;
    queue = await seedQueue(harness.ds, userId, 'Release');
  });

  const rowOf = (id: number): Promise<IssueQueue> => harness.ds.getRepository(IssueQueue).findOneByOrFail({ id });

  async function filled(count: number): Promise<SeededIssue[]> {
    const issues = await seedIssues(harness.ds, projectId, count);

    await seedEntries(harness.ds, queue.id, ...issues.map((issue) => issue.id));

    return issues;
  }

  describe('create and rename', () => {
    it('creates a queue with a uuid and the clock\'s timestamps', async () => {
      const outcome = await writer.create(userId, 'Next');

      expect(outcome.kind).toBe('created');
      const created = await harness.ds.getRepository(IssueQueue).findOneByOrFail({ userId, name: 'Next' });

      expect(created.uuid).toMatch(/^[0-9a-f-]{36}$/);
      expect([created.createdAt, created.updatedAt]).toEqual([HARNESS_START, HARNESS_START]);
    });

    it('answers name_taken for names differing by case or accents', async () => {
      await expect(writer.create(userId, 'RELÉASE')).resolves.toEqual({ kind: 'name_taken' });
    });

    it('creates nothing for a user that no longer exists', async () => {
      await expect(writer.create(999_999, 'Next')).resolves.toEqual({ kind: 'no_user' });
      expect(await harness.ds.getRepository(IssueQueue).countBy({ userId: 999_999 })).toBe(0);
    });

    it('refuses the queue after the cap, per user', async () => {
      for (let index = 1; index < MAX_QUEUES_PER_USER; index += 1) await seedQueue(harness.ds, userId);

      await expect(writer.create(userId, 'one more')).resolves.toEqual({ kind: 'limit' });
      await expect(writer.create(harness.intruder.userId, 'one more')).resolves.toMatchObject({ kind: 'created' });
    });

    it('renames, writes a change of case, and writes nothing for the stored name', async () => {
      await writer.rename(userId, queue.uuid, 'Release');
      expect((await rowOf(queue.id)).updatedAt).toEqual(SEED_TIME);

      harness.clock.advance(60_000);
      await expect(writer.rename(userId, queue.uuid, 'RELEASE')).resolves.toMatchObject({ kind: 'renamed' });

      const row = await rowOf(queue.id);

      expect(row.name).toBe('RELEASE');
      expect(row.updatedAt.getTime()).toBeGreaterThan(SEED_TIME.getTime());
    });

    it('answers name_taken on a rename to another queue\'s name', async () => {
      await seedQueue(harness.ds, userId, 'Other');

      await expect(writer.rename(userId, queue.uuid, 'other')).resolves.toEqual({ kind: 'name_taken' });
    });
  });

  describe('membership', () => {
    it('appends issues in any state, moving updated_at', async () => {
      const first = await seedIssue(harness.ds, projectId);
      const closed = await seedIssue(harness.ds, projectId, { state: 'closed' });

      harness.clock.advance(60_000);
      await writer.add(userId, queue.uuid, first.uuid);
      const outcome = await writer.add(userId, queue.uuid, closed.uuid);

      expect(outcome).toMatchObject({ kind: 'added', entry: { position: 2 } });
      expect(await entriesOf(harness.ds, queue.id)).toEqual(dense(first, closed));
      expect((await rowOf(queue.id)).updatedAt.getTime()).toBeGreaterThan(SEED_TIME.getTime());
    });

    it('refuses a repeat, before the cap', async () => {
      const [issue] = await filled(1);

      await seedFillerEntries(harness.ds, queue.id, MAX_ENTRIES_PER_QUEUE - 1);

      await expect(writer.add(userId, queue.uuid, issue.uuid)).resolves.toEqual({ kind: 'already_exists' });
    });

    it('refuses the entry after the cap', async () => {
      const issue = await seedIssue(harness.ds, projectId);

      await seedFillerEntries(harness.ds, queue.id, MAX_ENTRIES_PER_QUEUE);

      await expect(writer.add(userId, queue.uuid, issue.uuid)).resolves.toEqual({ kind: 'limit' });
    });

    it.each([['start', 0], ['middle', 1], ['end', 3]])('keeps positions dense removing from the %s', async (_where, index) => {
      const issues = await filled(4);

      await expect(writer.remove(userId, queue.uuid, issues[index].uuid)).resolves.toEqual({ kind: 'removed' });

      expect(await entriesOf(harness.ds, queue.id)).toEqual(dense(...issues.filter((_issue, at) => at !== index)));
    });

    it('answers not_in_queue for an issue that is not a member', async () => {
      const issue = await seedIssue(harness.ds, projectId);

      await expect(writer.remove(userId, queue.uuid, issue.uuid)).resolves.toEqual({ kind: 'not_in_queue' });
    });

    it('reverses a whole queue, matching ids case-insensitively', async () => {
      const issues = await filled(5);
      const reversed = [...issues].reverse();

      await expect(writer.reorder(userId, queue.uuid, reversed.map((issue) => issue.uuid.toUpperCase())))
        .resolves.toEqual({ kind: 'reordered' });

      expect(await entriesOf(harness.ds, queue.id)).toEqual(dense(...reversed));
    });

    it('writes nothing for the stored order', async () => {
      const issues = await filled(2);

      harness.clock.advance(60_000);
      await writer.reorder(userId, queue.uuid, issues.map((issue) => issue.uuid));

      expect((await rowOf(queue.id)).updatedAt).toEqual(SEED_TIME);
    });

    it.each([
      ['partial', (uuids: string[]) => uuids.slice(1)],
      ['extra', (uuids: string[]) => [...uuids, randomUUID()]],
      ['unknown', (uuids: string[]) => [...uuids.slice(1), randomUUID()]],
      ['repeated', (uuids: string[]) => [uuids[1], uuids[1], uuids[2]]],
    ])('answers stale for a %s list and changes nothing', async (_name, mangle) => {
      const issues = await filled(3);

      await expect(writer.reorder(userId, queue.uuid, mangle(issues.map((issue) => issue.uuid))))
        .resolves.toEqual({ kind: 'stale' });
      expect(await entriesOf(harness.ds, queue.id)).toEqual(dense(...issues));
    });

    it('accepts an empty list on an empty queue', async () => {
      await expect(writer.reorder(userId, queue.uuid, [])).resolves.toEqual({ kind: 'reordered' });
    });

    it('deletes a queue with its entries, and nothing else', async () => {
      const issues = await filled(2);
      const other = await seedQueue(harness.ds, userId);

      await seedEntries(harness.ds, other.id, issues[0].id);
      await writer.delete(userId, queue.uuid);

      expect(await entriesOf(harness.ds, queue.id)).toEqual([]);
      expect(await entriesOf(harness.ds, other.id)).toEqual(dense(issues[0]));
      expect(await harness.ds.getRepository(IssueQueue).countBy({ userId })).toBe(1);
      expect(await harness.ds.query('SELECT id FROM issues WHERE project_id = ?', [projectId])).toHaveLength(2);
    });
  });

  describe('ownership', () => {
    const missing = { message: 'Queue not found' };

    it('answers the same 404 for another user\'s queue on every write, changing nothing', async () => {
      const intruder = harness.intruder.userId;
      const [issue] = await filled(1);

      await expect(writer.rename(intruder, queue.uuid, 'mine')).rejects.toMatchObject(missing);
      await expect(writer.delete(intruder, queue.uuid)).rejects.toMatchObject(missing);
      await expect(writer.add(intruder, queue.uuid, harness.intruder.issueUuid)).rejects.toMatchObject(missing);
      await expect(writer.remove(intruder, queue.uuid, issue.uuid)).rejects.toMatchObject(missing);
      await expect(writer.reorder(intruder, queue.uuid, [issue.uuid])).rejects.toMatchObject(missing);
      await expect(writer.delete(userId, randomUUID())).rejects.toMatchObject(missing);

      expect(await entriesOf(harness.ds, queue.id)).toEqual(dense(issue));
      expect((await rowOf(queue.id)).name).toBe('Release');
    });

    it('answers Issue not found for another user\'s issue and for one of a deleted project', async () => {
      const deleted = await seedProject(harness.ds, userId, { deleted: true });
      const hidden = await seedIssue(harness.ds, deleted.id);

      for (const uuid of [harness.intruder.issueUuid, hidden.uuid, randomUUID()]) {
        await expect(writer.add(userId, queue.uuid, uuid)).rejects.toMatchObject({ message: 'Issue not found' });
      }
      expect(await entriesOf(harness.ds, queue.id)).toEqual([]);
    });
  });
});
