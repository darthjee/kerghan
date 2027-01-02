import { IssueQueue } from '../entities/issue-queue.entity.js';
import { IssuesEventsListener } from '../issues-events.listener.js';
import { IssuesService } from '../issues.service.js';
import { ProjectsService } from '../projects.service.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from './support/issues-db-harness.js';
import { seedProject, SEED_TIME, type SeededIssue, type SeededProject } from './support/issues-seeds.js';
import { dense, entriesOf, seedEntries, seedIssues, seedQueue, type SeededQueue } from './support/queue-seeds.js';
import { UserDeletedEvent } from '../../auth/events/user-deleted.event.js';
import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';

// The queue cleanup of every deletion (`docs/agents/specs/issue-queues/data-model.md#cleanup`).
describe('Issue queue deletion cleanup (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let userId: number;
  let project: SeededProject;
  let other: SeededProject;
  let queue: SeededQueue;
  let untouched: SeededQueue;
  /** Two issues of `project`, then two of `other`. */
  let issues: SeededIssue[];

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    userId = await seedUser(harness.ds, 'owner');
    project = await seedProject(harness.ds, userId);
    other = await seedProject(harness.ds, userId);
    issues = [...await seedIssues(harness.ds, project.id, 3), ...await seedIssues(harness.ds, other.id, 2)];
    queue = await seedQueue(harness.ds, userId);
    untouched = await seedQueue(harness.ds, userId);
    await seedEntries(harness.ds, untouched.id, issues[3].id, issues[4].id);
  });

  const idsOf = (list: SeededIssue[]): number[] => list.map((issue) => issue.id);

  it.each([['start', 0], ['middle', 2], ['end', 4]])('renumbers after deleting an issue at the %s', async (_where, at) => {
    const order = [issues[0], issues[3], issues[1], issues[4], issues[2]];

    await seedEntries(harness.ds, queue.id, ...idsOf(order));

    const target = order[at];
    const owner = idsOf(issues.slice(0, 3)).includes(target.id) ? project : other;

    await harness.get(IssuesService).delete(userId, owner.uuid, target.uuid);

    expect(await entriesOf(harness.ds, queue.id)).toEqual(dense(...order.filter((issue) => issue !== target)));
    expect((await harness.ds.getRepository(IssueQueue).findOneByOrFail({ id: queue.id })).updatedAt).toEqual(SEED_TIME);
  });

  it('renumbers every queue of a deleted project, keeping the order of the rest', async () => {
    await seedEntries(harness.ds, queue.id, ...idsOf([issues[2], issues[4], issues[0], issues[3], issues[1]]));

    await harness.get(ProjectsService).delete(userId, project.uuid);

    expect(await entriesOf(harness.ds, queue.id)).toEqual(dense(issues[4], issues[3]));
    expect(await entriesOf(harness.ds, untouched.id)).toEqual(dense(issues[3], issues[4]));
    expect(await harness.ds.getRepository(IssueQueue).countBy({ userId })).toBe(2);
  });

  it('removes the queues and entries of a deleted user and of nobody else', async () => {
    const intruderQueue = await seedQueue(harness.ds, harness.intruder.userId);

    await seedEntries(harness.ds, intruderQueue.id, harness.intruder.issueId);
    await seedEntries(harness.ds, queue.id, ...idsOf(issues));

    await harness.get(IssuesEventsListener).onUserDeleted(new UserDeletedEvent(userId));

    expect(await harness.ds.getRepository(IssueQueue).find()).toMatchObject([{ id: intruderQueue.id }]);
    expect(await entriesOf(harness.ds, queue.id)).toEqual([]);
    expect(await entriesOf(harness.ds, untouched.id)).toEqual([]);
    expect(await entriesOf(harness.ds, intruderQueue.id)).toEqual(dense({ id: harness.intruder.issueId }));
    expect(harness.logger.error).not.toHaveBeenCalled();
  });
});
