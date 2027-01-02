import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';
import { Issue } from '../entities/issue.entity.js';
import { MAX_ENTRIES_PER_QUEUE } from '../issue-queue-limits.js';
import { seedClaim } from './support/claim-seeds.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness, post } from './support/issues-http-db-harness.js';
import { seedDependency, seedIssue, seedProject, type SeededIssue, type SeededProject } from './support/issues-seeds.js';
import { dense, entriesOf, seedEntries, seedFillerEntries, seedIssues, seedQueue, type SeededQueue } from './support/queue-seeds.js';

const MISSING = '00000000-0000-4000-8000-000000000000';
const ENTRY_KEYS = ['issue', 'position', 'projectId', 'projectName'];

// The queue entry routes (`docs/agents/specs/issue-queues/api.md`) on real MySQL.
describe('Issue queue entry routes (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let userId: number;
  let cookie: string;
  let project: SeededProject;
  let queue: SeededQueue;
  let issues: SeededIssue[];
  let run = 0;

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    run += 1;
    harness.clock.set(new Date(Date.UTC(2026, 5, 1, 12, 0, 0) + run * 3_600_000));
    userId = await seedUser(harness.ds, 'owner');
    cookie = harness.sessionFor(userId);
    project = await seedProject(harness.ds, userId, { name: 'Website' });
    issues = await seedIssues(harness.ds, project.id, 3);
    queue = await seedQueue(harness.ds, userId);
  });

  const send = (suffix: string, body: Record<string, unknown> = {}, as = cookie, uuid = queue.uuid) => post(harness, `/queues/${uuid}/${suffix}`, as, body);
  const add = (issueId: string, as = cookie) => send('entries/add.json', { issueId }, as);
  const remove = (issueId: string) => send('entries/remove.json', { issueId });
  const reorder = (issueIds: string[]) => send('entries/reorder.json', { issueIds });
  const rows = () => entriesOf(harness.ds, queue.id);
  const uuidsOf = (list: SeededIssue[]) => list.map((issue) => issue.uuid);
  const ids = async (): Promise<string[]> => (await send('entries/ids.json').expect(200)).body.issueIds;
  const answerOf = (response: { status: number; body: { error?: unknown } }) => ({ status: response.status, error: response.body.error });

  it('appends, answering the entry with its project and the issue without body', async () => {
    const first = (await add(issues[1].uuid).expect(201)).body;
    const second = (await add(issues[0].uuid.toUpperCase()).expect(201)).body;

    expect(Object.keys(first).sort()).toEqual(ENTRY_KEYS);
    expect(first).toMatchObject({ position: 1, projectId: project.uuid, projectName: 'Website', issue: { id: issues[1].uuid } });
    expect(first.issue).not.toHaveProperty('body');
    expect(second.position).toBe(2);
    expect(await ids()).toEqual(uuidsOf([issues[1], issues[0]]));
    expect(await rows()).toEqual(dense(issues[1], issues[0]));
  });

  it('accepts closed, blocked and claimed issues', async () => {
    const closed = await seedIssue(harness.ds, project.id, { state: 'closed' });

    await seedDependency(harness.ds, { blockedIssueId: issues[0].id, blockingIssueId: issues[2].id });
    await seedClaim(harness.ds, issues[1].id, new Date(harness.clock.now().getTime() + 60_000));

    expect((await add(closed.uuid).expect(201)).body.issue.state).toBe('closed');
    expect((await add(issues[0].uuid).expect(201)).body.issue.blockedByCount).toBe(1);
    expect((await add(issues[1].uuid).expect(201)).body.issue.claim).not.toBeNull();
  });

  it('refuses a repeat and a full queue, changing nothing', async () => {
    await seedEntries(harness.ds, queue.id, issues[0].id);

    expect((await add(issues[0].uuid).expect(409)).body.error).toEqual({
      code: 'QUEUE_ENTRY_ALREADY_EXISTS', message: 'This issue is already in the queue',
    });
    expect(await rows()).toEqual(dense(issues[0]));

    await seedFillerEntries(harness.ds, queue.id, MAX_ENTRIES_PER_QUEUE - 1);
    expect((await add(issues[1].uuid).expect(409)).body.error).toEqual({
      code: 'QUEUE_ENTRIES_LIMIT_REACHED', message: 'This queue reached the maximum number of issues',
    });
    expect(await rows()).toHaveLength(MAX_ENTRIES_PER_QUEUE);
  });

  it('removes keeping the order of the others, and refuses a non-member', async () => {
    await seedEntries(harness.ds, queue.id, ...issues.map((issue) => issue.id));

    expect((await remove(issues[1].uuid).expect(200)).body).toEqual({});
    expect(await rows()).toEqual(dense(issues[0], issues[2]));
    expect((await remove(issues[1].uuid).expect(409)).body.error).toEqual({
      code: 'QUEUE_ENTRY_NOT_FOUND', message: 'This issue is not in the queue',
    });
    expect(await rows()).toEqual(dense(issues[0], issues[2]));
    expect(await harness.ds.getRepository(Issue).countBy({ projectId: project.id })).toBe(3);
  });

  it('reorders, echoing lowercased ids', async () => {
    await seedEntries(harness.ds, queue.id, ...issues.map((issue) => issue.id));
    const reversed = [...issues].reverse();

    const response = await reorder(uuidsOf(reversed).map((uuid) => uuid.toUpperCase())).expect(200);

    expect(response.body).toEqual({ issueIds: uuidsOf(reversed) });
    expect(await rows()).toEqual(dense(...reversed));
  });

  it('accepts an empty list on an empty queue', async () => {
    expect((await reorder([]).expect(200)).body).toEqual({ issueIds: [] });
  });

  it('answers QUEUE_REORDER_STALE to any list that is not the membership, changing nothing', async () => {
    await seedEntries(harness.ds, queue.id, issues[0].id, issues[1].id);
    const [first, second, outside] = uuidsOf(issues);

    for (const list of [[], [first], [first, second, outside], [first, outside], [first, harness.intruder.issueUuid], [first, MISSING]]) {
      expect(answerOf(await reorder(list))).toEqual({
        status: 409, error: { code: 'QUEUE_REORDER_STALE', message: 'The queue changed; reload and try again' },
      });
    }

    await reorder([first, first]).expect(400);
    expect(await rows()).toEqual(dense(issues[0], issues[1]));
  });

  it('reorders 5,000 ids through the route', async () => {
    const uuids = Array.from({ length: MAX_ENTRIES_PER_QUEUE }, (_unused, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`);

    await harness.ds.query(
      'INSERT INTO issues (uuid, project_id, title, state, created_at, updated_at) VALUES ?',
      [uuids.map((uuid) => [uuid, project.id, 'bulk', 'open', new Date(), new Date()])],
    );
    const seeded: Array<{ id: number }> = await harness.ds.query("SELECT id FROM issues WHERE title = 'bulk' ORDER BY uuid");

    await seedEntries(harness.ds, queue.id, ...seeded.map((row) => row.id));
    const reversed = [...uuids].reverse();

    expect((await reorder(reversed).expect(200)).body).toEqual({ issueIds: reversed });
    expect(await ids()).toEqual(reversed);
  });

  it('lists by position with totals, and answers an empty page past the end', async () => {
    await seedEntries(harness.ds, queue.id, issues[2].id, issues[0].id, issues[1].id);

    const page = (await send('entries.json', { page: 2, perPage: 2 }).expect(200)).body;

    expect(page.pagination).toEqual({ page: 2, perPage: 2, total: 3, totalPages: 2 });
    expect(page.entries.map((entry: { position: number; issue: { id: string } }) => [entry.position, entry.issue.id])).toEqual([[3, issues[1].uuid]]);
    expect((await send('entries.json').expect(200)).body.entries).toHaveLength(3);
    expect((await send('entries.json', { page: 3, perPage: 2 }).expect(200)).body.entries).toEqual([]);
  });

  it('returns only issues of the caller\'s live projects', async () => {
    const gone = await seedIssue(harness.ds, (await seedProject(harness.ds, userId, { deleted: true })).id);

    await seedEntries(harness.ds, queue.id, issues[0].id, gone.id, harness.intruder.issueId);

    expect(await ids()).toEqual([issues[0].uuid]);
    expect((await send('entries.json').expect(200)).body.pagination.total).toBe(1);
  });

  it('runs the same number of queries for one entry and for many', async () => {
    const queryCount = async (): Promise<number> => {
      const spy = jest.spyOn(harness.ds.logger, 'logQuery');

      await send('entries.json').expect(200);
      const { length } = spy.mock.calls;

      spy.mockRestore();

      return length;
    };

    await seedEntries(harness.ds, queue.id, issues[0].id);
    const single = await queryCount();

    await seedEntries(harness.ds, queue.id, ...(await seedIssues(harness.ds, project.id, 10)).map((issue) => issue.id));

    expect(single).toBeGreaterThan(0);
    expect(await queryCount()).toBe(single);
  });

  it('answers the same Issue not found for a missing, a foreign and a deleted-project issue', async () => {
    const gone = await seedIssue(harness.ds, (await seedProject(harness.ds, userId, { deleted: true })).id);

    for (const issueId of [MISSING, harness.intruder.issueUuid, gone.uuid]) {
      for (const response of [await add(issueId), await remove(issueId)]) {
        expect(answerOf(response)).toEqual({ status: 404, error: { code: 'NOT_FOUND', message: 'Issue not found' } });
      }
    }

    expect(await rows()).toEqual([]);
  });

  it('keeps another user out of every entry route, answering like a missing queue', async () => {
    await seedEntries(harness.ds, queue.id, issues[0].id);
    const intruder = harness.intruderCookie();
    const routes: Array<[string, Record<string, unknown>]> = [
      ['entries.json', {}],
      ['entries/ids.json', {}],
      ['entries/add.json', { issueId: harness.intruder.issueUuid }],
      ['entries/remove.json', { issueId: issues[0].uuid }],
      ['entries/reorder.json', { issueIds: [issues[0].uuid] }],
    ];

    for (const [suffix, body] of routes) {
      const foreign = await send(suffix, body, intruder);

      expect(answerOf(foreign)).toEqual({ status: 404, error: { code: 'NOT_FOUND', message: 'Queue not found' } });
      expect(answerOf(await send(suffix, body, intruder, MISSING))).toEqual(answerOf(foreign));
    }

    expect(await rows()).toEqual(dense(issues[0]));
  });
});
