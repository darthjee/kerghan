import { seedUser } from '../../../repositories/tests/support/two-user-baseline.js';
import { IssueQueue } from '../../entities/issue-queue.entity.js';
import { MAX_ENTRIES_PER_QUEUE, MAX_QUEUES_PER_USER } from '../../issue-queue-limits.js';
import { IssueQueueWriter } from '../../issue-queue-writer.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from '../support/issues-db-harness.js';
import { seedProject } from '../support/issues-seeds.js';
import { entriesOf, seedEntries, seedFillerEntries, seedIssues, seedQueue } from '../support/queue-seeds.js';

const RUNS = [1, 2, 3, 4, 5];

// Simultaneous queue writes (`docs/agents/specs/issue-queues/data-model.md#concurrency-and-lock-order`):
// the user row lock holds the queue cap, the queue row lock serializes the writes of one queue.
describe('Issue queue write races (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let writer: IssueQueueWriter;
  let userId: number;
  let projectId: number;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
    writer = harness.get(IssueQueueWriter);
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    userId = await seedUser(harness.ds, 'owner');
    projectId = (await seedProject(harness.ds, userId)).id;
  });

  const positionsOf = async (queueId: number): Promise<number[]> => (await entriesOf(harness.ds, queueId)).map(([, at]) => at);
  const upTo = (count: number): number[] => Array.from({ length: count }, (_unused, index) => index + 1);

  it.each(RUNS)('never passes the queue cap with simultaneous creations (run %i)', async () => {
    for (let index = 1; index < MAX_QUEUES_PER_USER; index += 1) await seedQueue(harness.ds, userId);

    const outcomes = await Promise.all(['x', 'y', 'z'].map((name) => writer.create(userId, name)));

    expect(outcomes.map((outcome) => outcome.kind).sort()).toEqual(['created', 'limit', 'limit']);
    expect(await harness.ds.getRepository(IssueQueue).countBy({ userId })).toBe(MAX_QUEUES_PER_USER);
  });

  it.each(RUNS)('creates one of two simultaneous queues of one name (run %i)', async () => {
    const outcomes = await Promise.all([writer.create(userId, 'Same'), writer.create(userId, 'same')]);

    expect(outcomes.map((outcome) => outcome.kind).sort()).toEqual(['created', 'name_taken']);
  });

  it.each(RUNS)('gives one name to one of two simultaneous renames (run %i)', async () => {
    const queues = [await seedQueue(harness.ds, userId), await seedQueue(harness.ds, userId)];

    const outcomes = await Promise.all(queues.map((queue) => writer.rename(userId, queue.uuid, 'Same')));

    expect(outcomes.map((outcome) => outcome.kind).sort()).toEqual(['name_taken', 'renamed']);
  });

  it.each(RUNS)('never passes the entry cap with simultaneous adds (run %i)', async () => {
    const queue = await seedQueue(harness.ds, userId);
    const issues = await seedIssues(harness.ds, projectId, 2);

    await seedFillerEntries(harness.ds, queue.id, MAX_ENTRIES_PER_QUEUE - 1);

    const outcomes = await Promise.all(issues.map((issue) => writer.add(userId, queue.uuid, issue.uuid)));

    expect(outcomes.map((outcome) => outcome.kind).sort()).toEqual(['added', 'limit']);
    expect(await positionsOf(queue.id)).toEqual(upTo(MAX_ENTRIES_PER_QUEUE));
  });

  it.each(RUNS)('gives two simultaneous adds consecutive positions (run %i)', async () => {
    const queue = await seedQueue(harness.ds, userId);
    const issues = await seedIssues(harness.ds, projectId, 2);

    await Promise.all(issues.map((issue) => writer.add(userId, queue.uuid, issue.uuid)));

    expect(await positionsOf(queue.id)).toEqual([1, 2]);
  });

  it.each(RUNS)('serializes add, remove and reorder on one queue without deadlock (run %i)', async () => {
    const queue = await seedQueue(harness.ds, userId);
    const [first, second, third, added] = await seedIssues(harness.ds, projectId, 4);

    await seedEntries(harness.ds, queue.id, first.id, second.id, third.id);

    const [, , reorder] = await Promise.all([
      writer.add(userId, queue.uuid, added.uuid),
      writer.remove(userId, queue.uuid, first.uuid),
      writer.reorder(userId, queue.uuid, [third, second, first].map((issue) => issue.uuid)),
    ]);

    expect(['reordered', 'stale']).toContain(reorder.kind);
    expect(await positionsOf(queue.id)).toEqual([1, 2, 3]);
  });

  it.each(RUNS)('leaves no entry when a queue is deleted while writes wait for it (run %i)', async () => {
    const queue = await seedQueue(harness.ds, userId);
    const [first, second] = await seedIssues(harness.ds, projectId, 2);

    await seedEntries(harness.ds, queue.id, first.id);

    const answers = await Promise.allSettled([
      writer.delete(userId, queue.uuid),
      writer.add(userId, queue.uuid, second.uuid),
      writer.remove(userId, queue.uuid, first.uuid),
    ]);

    for (const answer of answers) {
      if (answer.status === 'rejected') expect(answer.reason).toMatchObject({ message: 'Queue not found' });
    }
    expect(await entriesOf(harness.ds, queue.id)).toEqual([]);
  });

  it('reorders a full queue of the maximum size', async () => {
    const queue = await seedQueue(harness.ds, userId);
    const uuids = upTo(MAX_ENTRIES_PER_QUEUE).map((index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`);

    await harness.ds.query(
      'INSERT INTO issues (uuid, project_id, title, state, created_at, updated_at) VALUES ?',
      [uuids.map((uuid) => [uuid, projectId, 'bulk', 'open', new Date(), new Date()])],
    );

    const rows: Array<{ id: number }> = await harness.ds.query('SELECT id FROM issues WHERE project_id = ? ORDER BY uuid', [projectId]);

    await seedEntries(harness.ds, queue.id, ...rows.map((row) => row.id));
    await expect(writer.reorder(userId, queue.uuid, [...uuids].reverse())).resolves.toEqual({ kind: 'reordered' });

    expect(await entriesOf(harness.ds, queue.id)).toEqual(
      [...rows].reverse().map((row, index) => [row.id, index + 1]),
    );
  });
});
