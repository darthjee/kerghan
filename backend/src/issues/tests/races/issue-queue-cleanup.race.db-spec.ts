import { seedUser } from '../../../repositories/tests/support/two-user-baseline.js';
import { IssueQueueWriter } from '../../issue-queue-writer.js';
import { IssuesService } from '../../issues.service.js';
import { ProjectsService } from '../../projects.service.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from '../support/issues-db-harness.js';
import { seedProject, type SeededIssue, type SeededProject } from '../support/issues-seeds.js';
import { dense, entriesOf, seedEntries, seedIssues, seedQueue, type SeededQueue } from '../support/queue-seeds.js';
import { lockWaiterOn, until } from '../support/race-helpers.js';

const RUNS = [1, 2, 3, 4, 5];

// Queue writes against deletions (`docs/agents/specs/issue-queues/data-model.md#concurrency-and-lock-order`):
// no entry is left dangling, and deletions sharing queues do not deadlock.
describe('Issue queue cleanup races (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let userId: number;
  let project: SeededProject;
  let queue: SeededQueue;
  let kept: SeededIssue;
  let target: SeededIssue;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    jest.restoreAllMocks();
    userId = await seedUser(harness.ds, 'owner');
    project = await seedProject(harness.ds, userId);
    [kept, target] = await seedIssues(harness.ds, project.id, 2);
    queue = await seedQueue(harness.ds, userId);
    await seedEntries(harness.ds, queue.id, kept.id);
  });

  const add = () => harness.get(IssueQueueWriter).add(userId, queue.uuid, target.uuid);

  const deletions: Array<[string, () => Promise<unknown>, Array<'kept'>]> = [
    ['issue deletion', () => harness.get(IssuesService).delete(userId, project.uuid, target.uuid), ['kept']],
    ['project deletion', () => harness.get(ProjectsService).delete(userId, project.uuid), []],
  ];

  describe.each(deletions)('an add racing %s', (_name, remove, left) => {
    const expected = () => dense(...left.map(() => kept));

    it('answers Issue not found when the deletion holds the lock first', async () => {
      let pending: Promise<unknown> = Promise.resolve();
      const holder = harness.ds.createQueryRunner();

      // Holds the queue row, so the deletion stops there with its project lock taken.
      await holder.startTransaction();
      await holder.query('SELECT id FROM issues_queues WHERE id = ? FOR UPDATE', [queue.id]);
      await seedEntries(harness.ds, queue.id, target.id);

      const deletion = remove();

      await until(() => lockWaiterOn(harness.ds, 'issues_queues'), 'the deletion to wait on the queue lock');
      pending = add().catch((error: Error) => error.message);
      await until(() => lockWaiterOn(harness.ds, 'issues_projects'), 'the add to wait on the project lock');
      await holder.commitTransaction();
      await holder.release();
      await deletion;

      expect(await pending).toBe('Issue not found');
      expect(await entriesOf(harness.ds, queue.id)).toEqual(expected());
    });

    it('removes the new entry when the add holds the locks first', async () => {
      let deletion: Promise<unknown> = Promise.resolve();
      const holder = harness.ds.createQueryRunner();

      // Holds the queue row, so the add stops there with its project and issue locks taken.
      await holder.startTransaction();
      await holder.query('SELECT id FROM issues_queues WHERE id = ? FOR UPDATE', [queue.id]);

      const adding = add();

      await until(() => lockWaiterOn(harness.ds, 'issues_queues'), 'the add to wait on the queue lock');
      deletion = remove();
      await until(() => lockWaiterOn(harness.ds, 'issues_projects'), 'the deletion to wait on the project lock');
      await holder.commitTransaction();
      await holder.release();

      await expect(adding).resolves.toMatchObject({ kind: 'added' });
      await deletion;
      expect(await entriesOf(harness.ds, queue.id)).toEqual(expected());
    });
  });

  it.each(RUNS)('does not deadlock deletions in different projects that share queues (run %i)', async () => {
    const second = await seedProject(harness.ds, userId);
    const others = await seedIssues(harness.ds, second.id, 3);
    const mine = await seedIssues(harness.ds, project.id, 3);
    const shared = [queue, await seedQueue(harness.ds, userId), await seedQueue(harness.ds, userId)];
    const mixed = mine.flatMap((issue, index) => [issue.id, others[index].id]);

    await seedEntries(harness.ds, shared[0].id, ...mixed);
    await seedEntries(harness.ds, shared[1].id, ...[...mixed].reverse());
    await seedEntries(harness.ds, shared[2].id, ...mixed);

    await Promise.all([
      harness.get(ProjectsService).delete(userId, project.uuid),
      harness.get(ProjectsService).delete(userId, second.uuid),
    ]);

    expect(await entriesOf(harness.ds, shared[0].id)).toEqual([]);
    expect(await entriesOf(harness.ds, shared[1].id)).toEqual([]);
    expect(await entriesOf(harness.ds, shared[2].id)).toEqual([]);
  });

  it.each(RUNS)('stays dense with issue deletions racing writes on a shared queue (run %i)', async () => {
    const second = await seedProject(harness.ds, userId);
    const [theirs, last] = await seedIssues(harness.ds, second.id, 2);

    await seedEntries(harness.ds, queue.id, target.id, theirs.id, last.id);

    await Promise.all([
      harness.get(IssuesService).delete(userId, project.uuid, target.uuid),
      harness.get(IssuesService).delete(userId, second.uuid, theirs.uuid),
      harness.get(IssueQueueWriter).remove(userId, queue.uuid, kept.uuid),
    ]);

    expect(await entriesOf(harness.ds, queue.id)).toEqual(dense(last));
  });
});
