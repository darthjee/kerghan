import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';
import { IssueQueue } from '../entities/issue-queue.entity.js';
import { IssueEditRateLimiter } from '../issue-edit-rate-limiter.js';
import { MAX_QUEUES_PER_USER } from '../issue-queue-limits.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness, post } from './support/issues-http-db-harness.js';
import { seedIssue, seedProject, type SeededIssue } from './support/issues-seeds.js';
import { seedEntries, seedQueue } from './support/queue-seeds.js';

const MISSING = '00000000-0000-4000-8000-000000000000';
const QUEUE_KEYS = ['createdAt', 'entryCount', 'id', 'name', 'updatedAt'];
const WINDOW = 120;

// The queue routes (`docs/agents/specs/issue-queues/api.md`) on real MySQL.
describe('Issue queue routes (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let userId: number;
  let cookie: string;
  let issue: SeededIssue;
  let run = 0;

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    run += 1;
    // A fresh edit window per test: user ids repeat after each truncate.
    harness.clock.set(new Date(Date.UTC(2026, 5, 1, 12, 0, 0) + run * 3_600_000));
    userId = await seedUser(harness.ds, 'owner');
    cookie = harness.sessionFor(userId);
    issue = await seedIssue(harness.ds, (await seedProject(harness.ds, userId)).id);
  });

  const send = (path: string, body: Record<string, unknown> = {}, as = cookie) => post(harness, path, as, body);
  const create = (name: string, as = cookie) => send('/queues/create.json', { name }, as);
  const mine = (body: Record<string, unknown> = {}, as = cookie) => send('/queues/mine.json', body, as);
  const queuesOf = (owner = userId) => harness.ds.getRepository(IssueQueue).find({ where: { userId: owner }, order: { id: 'ASC' } });
  const namesOf = async (body: Record<string, unknown>) => (await mine(body).expect(200)).body.queues.map((queue: { name: string }) => queue.name);
  const answerOf = (response: { status: number; body: { error?: unknown } }) => ({ status: response.status, error: response.body.error });

  it('creates, lists, shows, renames and deletes a queue, exposing public fields only', async () => {
    const created = (await create('  Release 2  ').expect(201)).body;
    const path = `/queues/${created.id}`;

    expect(Object.keys(created).sort()).toEqual(QUEUE_KEYS);
    expect(created).toMatchObject({ name: 'Release 2', entryCount: 0, createdAt: harness.clock.now().toISOString() });
    expect((await mine().expect(200)).body).toEqual({ queues: [created], pagination: { page: 1, perPage: 50, total: 1, totalPages: 1 } });
    expect((await send(`${path}/show.json`).expect(200)).body).toEqual(created);

    await seedEntries(harness.ds, (await queuesOf())[0].id, issue.id);
    harness.clock.advance(5_000);
    const renamed = (await send(`${path}/edit.json`, { name: 'Release 3' }).expect(200)).body;

    expect(renamed).toEqual({ ...created, name: 'Release 3', entryCount: 1, updatedAt: harness.clock.now().toISOString() });
    expect((await send(`${path}/delete.json`).expect(200)).body).toEqual({});
    expect(await queuesOf()).toEqual([]);
    await send(`${path}/show.json`).expect(404);
  });

  it('writes nothing for a rename to the stored name, and writes a change of case', async () => {
    const created = (await create('Release').expect(201)).body;

    harness.clock.advance(5_000);
    expect((await send(`/queues/${created.id}/edit.json`, { name: ' Release ' }).expect(200)).body).toEqual(created);
    expect((await send(`/queues/${created.id}/edit.json`, { name: 'RELEASE' }).expect(200)).body).toMatchObject({
      name: 'RELEASE', updatedAt: harness.clock.now().toISOString(),
    });
  });

  it('refuses names differing by case or accents on create and rename, logging neither', async () => {
    await create('Caf\u00e9 SECRETNAME').expect(201);
    const other = (await create('Other').expect(201)).body;
    const before = await queuesOf();

    for (const response of [await create('cafe secretname'), await send(`/queues/${other.id}/edit.json`, { name: 'CAF\u00c9 secretname' })]) {
      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({ code: 'QUEUE_NAME_TAKEN', message: 'A queue with this name already exists' });
    }

    const { debug, info, warn, error } = harness.logger;

    expect(JSON.stringify([debug, info, warn, error].map((mock) => mock.mock.calls)).toLowerCase()).not.toContain('secretname');
    expect(await queuesOf()).toEqual(before);
  });

  it('refuses the queue after the cap', async () => {
    for (let index = 0; index < MAX_QUEUES_PER_USER; index += 1) await seedQueue(harness.ds, userId);

    expect((await create('One more').expect(409)).body.error).toEqual({
      code: 'QUEUES_LIMIT_REACHED', message: 'You reached the maximum number of queues',
    });
    expect(await queuesOf()).toHaveLength(MAX_QUEUES_PER_USER);
  });

  it('orders by name, pages, totals and answers an empty page past the end', async () => {
    for (const name of ['beta', 'Alpha', 'gamma']) await seedQueue(harness.ds, userId, name);

    expect(await namesOf({})).toEqual(['Alpha', 'beta', 'gamma']);
    expect(await namesOf({ page: 2, perPage: 2 })).toEqual(['gamma']);
    expect((await mine({ page: 3, perPage: 2 }).expect(200)).body).toEqual({
      queues: [], pagination: { page: 3, perPage: 2, total: 3, totalPages: 2 },
    });
  });

  it('says which queues hold the asked issue', async () => {
    const holding = await seedQueue(harness.ds, userId, 'a');

    await seedQueue(harness.ds, userId, 'b');
    await seedEntries(harness.ds, holding.id, issue.id);

    const { queues } = (await mine({ issueId: issue.uuid }).expect(200)).body;

    expect(queues.map((queue: { contains: boolean; entryCount: number }) => [queue.contains, queue.entryCount])).toEqual([[true, 1], [false, 0]]);
  });

  it('answers the same Issue not found for a missing, a foreign and a deleted-project issue', async () => {
    const deleted = await seedIssue(harness.ds, (await seedProject(harness.ds, userId, { deleted: true })).id);

    for (const issueId of [MISSING, harness.intruder.issueUuid, deleted.uuid]) {
      expect(answerOf(await mine({ issueId }))).toEqual({ status: 404, error: { code: 'NOT_FOUND', message: 'Issue not found' } });
    }
  });

  it('runs the same number of queries for one queue and for many', async () => {
    const queryCount = async (): Promise<number> => {
      const spy = jest.spyOn(harness.ds.logger, 'logQuery');

      await mine({ issueId: issue.uuid }).expect(200);
      const { length } = spy.mock.calls;

      spy.mockRestore();

      return length;
    };

    await seedEntries(harness.ds, (await seedQueue(harness.ds, userId)).id, issue.id);
    const single = await queryCount();

    for (let index = 0; index < 10; index += 1) await seedEntries(harness.ds, (await seedQueue(harness.ds, userId)).id, issue.id);

    expect(single).toBeGreaterThan(0);
    expect(await queryCount()).toBe(single);
  });

  it('keeps another user out of every queue route, answering like a missing queue', async () => {
    const queue = await seedQueue(harness.ds, userId, 'Private');
    const before = await queuesOf();
    const intruder = harness.intruderCookie();

    expect((await mine({}, intruder).expect(200)).body.queues).toEqual([]);

    for (const [suffix, body] of [['show.json', {}], ['edit.json', { name: 'Taken over' }], ['delete.json', {}]] as const) {
      const foreign = await send(`/queues/${queue.uuid}/${suffix}`, body, intruder);

      expect(answerOf(foreign)).toEqual({ status: 404, error: { code: 'NOT_FOUND', message: 'Queue not found' } });
      expect(answerOf(await send(`/queues/${MISSING}/${suffix}`, body, intruder))).toEqual(answerOf(foreign));
    }

    await create('private', intruder).expect(201);
    expect(await queuesOf()).toEqual(before);
  });

  describe('the edit window', () => {
    const limiter = () => harness.get(IssueEditRateLimiter);
    const writes: Array<[string, (queueUuid: string) => [string, Record<string, unknown>]]> = [
      ['create', () => ['/queues/create.json', { name: 'New' }]],
      ['rename', (uuid) => [`/queues/${uuid}/edit.json`, { name: 'Renamed' }]],
      ['delete', (uuid) => [`/queues/${uuid}/delete.json`, {}]],
      ['add', (uuid) => [`/queues/${uuid}/entries/add.json`, { issueId: issue.uuid }]],
      ['remove', (uuid) => [`/queues/${uuid}/entries/remove.json`, { issueId: issue.uuid }]],
      ['reorder', (uuid) => [`/queues/${uuid}/entries/reorder.json`, { issueIds: [] }]],
    ];

    it.each(writes)('counts %s once', async (_name, request) => {
      const queue = await seedQueue(harness.ds, userId);

      limiter().consume(userId, WINDOW - 2);
      expect((await send(...request(queue.uuid))).status).not.toBe(429);

      expect(limiter().consume(userId, 1)).toEqual({ allowed: true });
      expect(limiter().consume(userId, 1)).toMatchObject({ allowed: false });
    });

    it.each(writes)('answers 429 to %s before any lookup, writing nothing', async (_name, request) => {
      await seedQueue(harness.ds, userId);
      const before = await queuesOf();

      limiter().consume(userId, WINDOW);
      const response = await send(...request(MISSING)).expect(429);

      expect(response.body.error.code).toBe('ISSUE_EDIT_RATE_LIMITED');
      expect(await queuesOf()).toEqual(before);
    });

    it('does not limit the reads', async () => {
      const queue = await seedQueue(harness.ds, userId);

      limiter().consume(userId, WINDOW);

      await mine().expect(200);
      for (const suffix of ['show.json', 'entries.json', 'entries/ids.json']) await send(`/queues/${queue.uuid}/${suffix}`).expect(200);
    });
  });
});
