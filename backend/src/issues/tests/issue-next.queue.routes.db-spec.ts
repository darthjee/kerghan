import { claimedIssueIds, seedClaim } from './support/claim-seeds.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness, post } from './support/issues-http-db-harness.js';
import {
  type IssueSeed,
  seedDependency,
  seedIssue,
  seedLabels,
  seedProject,
  seedSubIssue,
  type SeededIssue,
  type SeededProject,
} from './support/issues-seeds.js';
import { addLinkUser, buildLinkWorld, type LinkWorld, seedSecondProject, seedSecondRepository } from './support/link-fixture.js';
import { dense, entriesOf, seedEntries, seedQueue, type SeededQueue } from './support/queue-seeds.js';
import { ErrorCodes } from '../../core/error-codes.js';

const MAX_PER_WINDOW = 20;

// `next.json` over a queue (`docs/agents/specs/issue-queues/next-issue.md`): the queue's order, the
// filters that narrow it, the skipped entries, ownership and the order of the refusals.
describe('POST /issues/next.json with a queue (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;
  let queue: SeededQueue;

  const MISSING = '00000000-0000-4000-8000-000000000000';
  const REPOSITORY = 'darthjee/kerghan';

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness({ KERGHAN_ISSUES_NEXT_MAX_PER_WINDOW: `${MAX_PER_WINDOW}` });
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    world = await buildLinkWorld(harness);
    queue = await seedQueue(harness.ds, world.userId);
  });

  const next = (body: Record<string, unknown> = {}, cookie = world.cookie) => post(harness, '/issues/next.json', cookie, { queue: queue.uuid, ...body });
  const answer = async (body: Record<string, unknown> = {}) => (await next(body).expect(200)).body;
  const pick = async (body: Record<string, unknown> = {}): Promise<string | null> => (await answer(body)).issue?.id ?? null;
  const make = async (project: SeededProject = world.project, labels: string[] = [], seed: IssueSeed = {}): Promise<SeededIssue> => {
    const issue = await seedIssue(harness.ds, project.id, seed);

    if (labels.length > 0) await seedLabels(harness.ds, issue.id, ...labels);

    return issue;
  };
  const enqueue = (...issues: SeededIssue[]) => seedEntries(harness.ds, queue.id, ...issues.map((issue) => issue.id));
  const later = () => new Date(harness.clock.now().getTime() + 60_000);

  /** Claims what each call answers, so the calls list the order. */
  async function order(body: Record<string, unknown> = {}): Promise<Array<string | null>> {
    const answered: Array<string | null> = [];

    for (;;) {
      const id = await pick({ ...body, claim: {} });

      if (id === null) return answered;
      answered.push(id);
    }
  }

  /** Four queued issues over three projects, one without a repository, queued in reverse age. */
  async function spanning(): Promise<SeededIssue[]> {
    const second = await seedSecondProject(harness, world.userId);
    const local = await seedProject(harness.ds, world.userId);
    const older = await make();
    const younger = await make();
    const issues = [younger, await make(second), await make(local), older];

    await enqueue(...issues);

    return issues;
  }

  it('answers in queue order across projects, which differs from the repository order', async () => {
    const issues = await spanning();
    const [younger, , , older] = issues;
    const repositoryFirst = await post(harness, '/issues/next.json', world.cookie, { repository: REPOSITORY }).expect(200);

    expect(repositoryFirst.body.issue.id).toBe(older.uuid);
    expect(await pick()).toBe(younger.uuid);
    expect(await claimedIssueIds(harness.ds)).toEqual([]);
    expect(await order()).toEqual(issues.map((issue) => issue.uuid));
  });

  it('skips closed, blocked and claimed entries, which keep their positions and are counted', async () => {
    const closed = await make(world.project, [], { state: 'closed' });
    const blocked = await make();
    const claimed = await make();
    const free = await make();
    const outside = await make();

    await seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: outside.id });
    await seedClaim(harness.ds, claimed.id, later());
    await enqueue(closed, blocked, claimed, free);

    const body = await answer({ claim: {} });

    expect(body).toMatchObject({ issue: { id: free.uuid }, blockedCount: 1, claimedCount: 1 });
    expect(await entriesOf(harness.ds, queue.id)).toEqual(dense(closed, blocked, claimed, free));
    expect(await answer()).toMatchObject({ issue: null, claim: null, blockedCount: 1, claimedCount: 2 });
  });

  it('narrows by labels, excludeLabels, epic and repository without reordering', async () => {
    const second = await seedSecondProject(harness, world.userId);
    const epic = await make(world.project, ['x']);
    const wip = await make(world.project, ['x', 'wip']);
    const child = await make(second, ['x']);
    const leaf = await make(world.project, ['x']);
    const plain = await make();

    await seedSubIssue(harness.ds, { parentIssueId: epic.id, childIssueId: child.id });
    await seedSubIssue(harness.ds, { parentIssueId: child.id, childIssueId: leaf.id });
    await enqueue(plain, wip, leaf, epic, child);

    expect(await order({ labels: ['x'], excludeLabels: ['wip'] })).toEqual([leaf, epic, child].map((issue) => issue.uuid));
    await harness.ds.query('DELETE FROM issues_claims');
    expect(await order({ epic: epic.uuid })).toEqual([leaf, child].map((issue) => issue.uuid));
    await harness.ds.query('DELETE FROM issues_claims');
    expect(await order({ repository: REPOSITORY })).toEqual([plain, wip, leaf, epic].map((issue) => issue.uuid));
    await harness.ds.query('DELETE FROM issues_claims');
    expect(await order({ repository: 'darthjee/second' })).toEqual([child.uuid]);
    expect(await entriesOf(harness.ds, queue.id)).toEqual(dense(plain, wip, leaf, epic, child));
  });

  it('answers an empty success for a repository with no queued entry, and for an empty queue', async () => {
    const empty = { issue: null, claim: null, blockedCount: 0, claimedCount: 0 };

    expect(await answer({ claim: {} })).toEqual(empty);
    await seedSecondProject(harness, world.userId);
    await enqueue(await make());

    expect(await answer({ repository: 'darthjee/second' })).toEqual(empty);
    expect(await answer({ repository: 'darthjee/second', claim: {} })).toEqual(empty);
    expect(await claimedIssueIds(harness.ds)).toEqual([]);
  });

  it('answers the same 404 for a missing and another user\'s queue, claiming nothing', async () => {
    const other = await addLinkUser(harness, 'other');

    await enqueue(await make());

    const missing = await next({ queue: MISSING, claim: {} }).expect(404);
    const foreign = await next({ claim: {} }, other.cookie).expect(404);
    const strip = ({ body }: { body: Record<string, unknown> }) => ({ ...body, timestamp: null });

    expect(missing.body.error).toMatchObject({ code: ErrorCodes.NOT_FOUND, message: 'Queue not found' });
    expect(strip(foreign)).toEqual(strip(missing));
    expect(await claimedIssueIds(harness.ds)).toEqual([]);
  });

  it('checks the queue, then the repository, then the epic', async () => {
    const repository = 'darthjee/second';
    const message = async (body: Record<string, unknown>) => (await next(body).expect(404)).body.error.message;

    seedSecondRepository(harness, world.userId);

    expect(await message({ queue: MISSING, repository, epic: MISSING })).toBe('Queue not found');
    expect(await message({ repository, epic: MISSING })).toBe('Project not found');
    expect(await message({ repository: REPOSITORY, epic: MISSING })).toBe('Issue not found');
  });

  it('shares the window with repository requests, refusing before the queue lookup', async () => {
    for (let call = 0; call < MAX_PER_WINDOW; call += 1) {
      await next(call % 2 === 0 ? {} : { queue: undefined, repository: REPOSITORY }).expect(200);
    }

    const refused = await next({ queue: MISSING, claim: {} }).expect(429);

    expect(refused.body.error.code).toBe(ErrorCodes.ISSUE_NEXT_RATE_LIMITED);
  });
});
