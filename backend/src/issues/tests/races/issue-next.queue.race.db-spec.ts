import { IssueNextService } from '../../issue-next.service.js';
import { IssueQueueCleanup } from '../../issue-queue-cleanup.js';
import { IssueQueueWriter } from '../../issue-queue-writer.js';
import { IssuesAccess } from '../../issues-access.js';
import { IssuesService } from '../../issues.service.js';
import { ProjectsService } from '../../projects.service.js';
import type { NextIssueInput, NextIssueResponse } from '../../types/issues-api.types.js';
import { claimedIssueIds } from '../support/claim-seeds.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness } from '../support/issues-http-db-harness.js';
import { seedIssue, type SeededIssue, type SeededProject } from '../support/issues-seeds.js';
import { buildLinkWorld, type LinkWorld, seedSecondProject } from '../support/link-fixture.js';
import { seedEntries, seedQueue, type SeededQueue } from '../support/queue-seeds.js';
import { lockWaiterOn, until } from '../support/race-helpers.js';

const RUNS = [1, 2, 3, 4, 5];

// Queue claims against concurrent claimers and writers
// (`docs/agents/specs/issue-queues/next-issue.md#claims`): every claimer locks the projects, then the
// issue, and checks it again; no queue lock is taken.
describe('Queue claim races (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;
  let other: SeededProject;
  let first: SeededIssue;
  let second: SeededIssue;
  let queue: SeededQueue;

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness({ KERGHAN_ISSUES_NEXT_MAX_PER_WINDOW: '1000' });
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    jest.restoreAllMocks();
    world = await buildLinkWorld(harness);
    other = await seedSecondProject(harness, world.userId);
    first = await seedIssue(harness.ds, world.project.id);
    second = await seedIssue(harness.ds, other.id);
    queue = await seedQueue(harness.ds, world.userId);
    await seedEntries(harness.ds, queue.id, first.id, second.id);
  });

  const claim = (scope: Pick<NextIssueInput, 'queue' | 'repository'> = { queue: queue.uuid }): Promise<NextIssueResponse> => harness
    .get(IssueNextService)
    .next(world.userId, {
      labels: [], excludeLabels: [], epic: null, priorityLabels: [], claim: { leaseSeconds: 60 }, ...scope,
    });

  const idsOf = (answers: NextIssueResponse[]): string[] => answers.flatMap((answer) => (answer.issue === null ? [] : [answer.issue.id]));

  /** Claim rows whose issue is gone. */
  const orphans = async (): Promise<unknown[]> => harness.ds.query(
    'SELECT held.issue_id FROM issues_claims held LEFT JOIN issues issue ON issue.id = held.issue_id WHERE issue.id IS NULL',
  );

  it.each(RUNS)('never hands one issue to two claims of one queue (run %i)', async () => {
    const answers = await Promise.all([claim(), claim(), claim()]);

    expect(idsOf(answers).sort()).toEqual([first.uuid, second.uuid].sort());
  });

  it.each(RUNS)('never hands one issue to claims through two queues sharing it (run %i)', async () => {
    const shared = await seedQueue(harness.ds, world.userId);

    await seedEntries(harness.ds, shared.id, second.id, first.id);

    const answers = await Promise.all([claim(), claim({ queue: shared.uuid })]);

    expect(idsOf(answers).sort()).toEqual([first.uuid, second.uuid].sort());
  });

  it.each(RUNS)('never hands one issue to a queue claim and a repository claim (run %i)', async () => {
    const answers = await Promise.all([claim(), claim({ repository: 'darthjee/kerghan' })]);
    const ids = idsOf(answers);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(first.uuid);
  });

  const deletions = [
    {
      name: 'project deletion',
      run: () => harness.get(ProjectsService).delete(world.userId, world.project.uuid),
      cleanup: 'removeForProject' as const,
      table: 'issues_projects',
    },
    {
      name: 'issue deletion',
      run: () => harness.get(IssuesService).delete(world.userId, world.project.uuid, first.uuid),
      cleanup: 'removeForIssues' as const,
      table: 'issues_projects',
    },
  ];

  describe.each(deletions)('against $name', (deletion) => {
    it('lets the deletion that holds the project lock finish, then claims what is left', async () => {
      const cleanup = harness.get(IssueQueueCleanup);
      const original = cleanup[deletion.cleanup].bind(cleanup) as (...args: unknown[]) => Promise<void>;
      let pending: Promise<NextIssueResponse> | undefined;

      jest.spyOn(cleanup, deletion.cleanup).mockImplementationOnce(async (...args: unknown[]) => {
        pending = claim();
        await until(() => lockWaiterOn(harness.ds, deletion.table), 'the claim to wait on the project lock');

        return original(...args);
      });

      await deletion.run();

      expect((await pending!).issue?.id).toBe(second.uuid);
      expect(await claimedIssueIds(harness.ds)).toEqual([second.id]);
      expect(await orphans()).toEqual([]);
    });

    it('makes a deletion wait for the claim that holds the project locks, then drops the claim', async () => {
      const access = harness.get(IssuesAccess);
      const original = access.lockLiveProjects.bind(access);
      let deleting: Promise<unknown> = Promise.resolve();

      jest.spyOn(access, 'lockLiveProjects').mockImplementationOnce(async (userId, manager) => {
        const locked = await original(userId, manager);

        deleting = deletion.run();
        await until(() => lockWaiterOn(harness.ds, deletion.table), 'the deletion to wait on the project lock');

        return locked;
      });

      expect((await claim()).issue?.id).toBe(first.uuid);
      await deleting;

      expect(await orphans()).toEqual([]);
      expect((await claim()).issue?.id).toBe(second.uuid);
    });
  });

  it('passes over a candidate closed while the claim waits for its lock', async () => {
    let pending: Promise<NextIssueResponse> | undefined;

    await harness.ds.transaction(async (manager) => {
      await manager.query("UPDATE issues SET state = 'closed' WHERE id = ?", [first.id]);
      pending = claim();
      await until(() => lockWaiterOn(harness.ds, 'issues'), 'the claim to wait on the issue lock');
    });

    expect((await pending!).issue?.id).toBe(second.uuid);
    expect(await claimedIssueIds(harness.ds)).toEqual([second.id]);
  });

  it('answers empty for a queue deleted after it was resolved', async () => {
    const access = harness.get(IssuesAccess);
    const original = access.findOwnQueue.bind(access);

    jest.spyOn(access, 'findOwnQueue').mockImplementationOnce(async (userId, uuid) => {
      const found = await original(userId, uuid);

      await harness.get(IssueQueueWriter).delete(userId, uuid);

      return found;
    });

    await expect(claim()).resolves.toEqual({ issue: null, claim: null, blockedCount: 0, claimedCount: 0 });
  });
});
