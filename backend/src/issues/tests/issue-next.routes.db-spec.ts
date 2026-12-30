import { IssueClaim } from '../entities/issue-claim.entity.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueNextRateLimiter } from '../issue-next-rate-limiter.js';
import { claimedIssueIds, seedClaim } from './support/claim-seeds.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness, post } from './support/issues-http-db-harness.js';
import {
  type IssueSeed,
  seedDependency,
  seedIssue,
  seedLabels,
  seedLink,
  seedProject,
  seedSubIssue,
  type SeededIssue,
} from './support/issues-seeds.js';
import { buildLinkWorld, linkRepository, type LinkWorld, rowCount, seedSecondProject } from './support/link-fixture.js';

// The next-issue route (`docs/agents/specs/next-workable-issue/next-issue.md`): filters, the
// workable rule, ordering, counts and claiming.
describe('POST /issues/next.json (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;

  const MISSING = '00000000-0000-4000-8000-000000000000';
  const REPOSITORY = 'darthjee/kerghan';

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness({ KERGHAN_ISSUES_NEXT_MAX_PER_WINDOW: '50' });
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    world = await buildLinkWorld(harness);
  });

  const next = (body: Record<string, unknown> = {}, cookie = world.cookie) => post(harness, '/issues/next.json', cookie, { repository: REPOSITORY, ...body });
  const pick = async (body: Record<string, unknown> = {}): Promise<string | null> => (await next(body).expect(200)).body.issue?.id ?? null;
  const make = async (labels: string[] = [], seed: IssueSeed = {}): Promise<SeededIssue> => {
    const issue = await seedIssue(harness.ds, world.project.id, seed);

    if (labels.length > 0) await seedLabels(harness.ds, issue.id, ...labels);

    return issue;
  };
  const block = (blocked: SeededIssue, blocking: SeededIssue) => seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: blocking.id });
  const under = (parent: SeededIssue, child: SeededIssue) => seedSubIssue(harness.ds, { parentIssueId: parent.id, childIssueId: child.id });
  const later = (ms = 60_000) => new Date(harness.clock.now().getTime() + ms);
  const counts = async (body: Record<string, unknown> = {}) => {
    const { blockedCount, claimedCount } = (await next(body).expect(200)).body;

    return { blockedCount, claimedCount };
  };

  describe('filters', () => {
    it('answers the issue object, open issues only, with no claim by default', async () => {
      await make([], { state: 'closed' });
      const open = await make(['Bug']);
      const response = await next().expect(200);

      expect(response.body).toMatchObject({ claim: null, blockedCount: 0, claimedCount: 0 });
      expect(response.body.issue).toMatchObject({ id: open.uuid, labels: ['Bug'], claim: null });
      expect(await claimedIssueIds(harness.ds)).toEqual([]);
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it('requires every label, comparing case-insensitively and accent-sensitively', async () => {
      await make(['ready']);
      const both = await make(['Ready', 'Backend']);

      expect(await pick({ labels: ['READY', 'backend'] })).toBe(both.uuid);
      expect(await pick({ labels: ['réady'] })).toBeNull();
    });

    it('leaves out every excluded label, and a name in both matches nothing', async () => {
      await make(['wip']);
      const free = await make(['ready']);

      expect(await pick({ excludeLabels: ['WIP'] })).toBe(free.uuid);
      expect(await pick({ labels: ['ready'], excludeLabels: ['ready'] })).toBeNull();
    });

    it('treats empty arrays as omitted', async () => {
      const issue = await make();

      expect(await pick({ labels: [], excludeLabels: [], priorityLabels: [] })).toBe(issue.uuid);
    });

    it('restricts to the descendants of the epic, at any level, through other projects', async () => {
      const epic = await make(['x']);
      await make(['x']);
      const second = await seedSecondProject(harness, world.userId);
      const middle = await seedIssue(harness.ds, second.id);
      const leaf = await make(['x']);

      await under(epic, middle);
      await under(middle, leaf);

      expect(await pick({ epic: epic.uuid })).toBe(leaf.uuid);
      expect(await pick({ epic: epic.uuid, labels: ['x'], excludeLabels: ['y'] })).toBe(leaf.uuid);
      expect(await pick({ epic: leaf.uuid })).toBeNull();
    });
  });

  describe('blocked and claimed', () => {
    it('skips an issue with an open blocker of any project, but not a closed one', async () => {
      const second = await seedSecondProject(harness, world.userId);
      const blocker = await seedIssue(harness.ds, second.id);
      const blocked = await make();

      await block(blocked, blocker);
      expect((await next().expect(200)).body).toMatchObject({ issue: null, claim: null, blockedCount: 1, claimedCount: 0 });

      await harness.ds.getRepository(Issue).update({ id: blocker.id }, { state: 'closed' });
      expect(await pick()).toBe(blocked.uuid);
    });

    it('never answers a dependency cycle', async () => {
      const [first, second] = [await make(), await make()];

      await block(first, second);
      await block(second, first);

      expect((await next().expect(200)).body).toMatchObject({ issue: null, blockedCount: 2 });
    });

    it('skips an unexpired claim, the caller\'s own included, and counts a blocked claimed one as blocked', async () => {
      const blocker = await make();
      const blocked = await make();
      const claimed = await make();
      const free = await make();

      await block(blocked, blocker);
      await seedClaim(harness.ds, blocker.id, later());
      await seedClaim(harness.ds, blocked.id, later());
      await seedClaim(harness.ds, claimed.id, later());

      expect(await counts()).toEqual({ blockedCount: 1, claimedCount: 2 });
      expect(await pick()).toBe(free.uuid);
      harness.clock.advance(60_000);
      expect(await pick()).toBe(blocker.uuid);
    });
  });

  describe('ordering', () => {
    const link = (issue: SeededIssue, githubNumber: number) => seedLink(harness.ds, { userId: world.userId, issueId: issue.id, githubNumber });
    const createdAt = (issue: SeededIssue, value: string) => harness.ds.getRepository(Issue).update({ id: issue.id }, { createdAt: new Date(value) });

    /** Claims what each call answers, so the calls list the order. */
    async function order(body: Record<string, unknown> = {}): Promise<string[]> {
      const found: string[] = [];

      for (;;) {
        const id = await pick({ ...body, claim: {} });

        if (id === null) return found;
        found.push(id);
      }
    }

    it('takes linked issues by number, then unlinked ones by creation date, then by id', async () => {
      const newer = await make();
      const older = await make();
      const tied = await make();
      const high = await make();
      const low = await make();

      await createdAt(newer, '2026-05-02T00:00:00Z');
      await createdAt(older, '2026-05-01T00:00:00Z');
      await createdAt(tied, '2026-05-01T00:00:00Z');
      await link(high, 20);
      await link(low, 3);

      expect(await order()).toEqual([low, high, older, tied, newer].map((issue) => issue.uuid));
    });

    it('puts the earliest priority label first and issues with none last', async () => {
      const none = await make();
      const second = await make(['Soon']);
      const first = await make(['soon', 'Urgent']);

      await link(none, 1);

      expect(await order({ priorityLabels: ['urgent', 'soon'] })).toEqual([first, second, none].map((issue) => issue.uuid));
    });
  });

  describe('claiming', () => {
    const claims = () => harness.ds.getRepository(IssueClaim).find();
    const lease = async (body: Record<string, unknown>) => (await next({ claim: body }).expect(200)).body.claim as { id: string; expiresAt: string };

    it('claims the answered issue for an hour by default, counting only the others', async () => {
      const issue = await make();
      const before = await harness.ds.getRepository(Issue).findOneByOrFail({ id: issue.id });

      harness.clock.advance(5_000);
      const response = await next({ claim: {} }).expect(200);
      const expiresAt = new Date(harness.clock.now().getTime() + 3_600_000).toISOString();

      expect(response.body.claim).toEqual({ id: (await claims())[0].uuid, expiresAt });
      expect(response.body.issue.claim).toEqual({ expiresAt });
      expect(response.body).toMatchObject({ claimedCount: 0 });
      expect(await counts({ claim: {} })).toEqual({ blockedCount: 0, claimedCount: 1 });
      expect((await harness.ds.getRepository(Issue).findOneByOrFail({ id: issue.id })).updatedAt).toEqual(before.updatedAt);
      expect(await rowCount(harness, 'issues_pending_writes')).toBe(0);
    });

    it('accepts the lease bounds and replaces an expired claim with a new id', async () => {
      await make();
      const short = await lease({ leaseSeconds: 1 });

      expect(short.expiresAt).toBe(new Date(harness.clock.now().getTime() + 1_000).toISOString());
      harness.clock.advance(1_000);

      const long = await lease({ leaseSeconds: 86_400 });

      expect(long.id).not.toBe(short.id);
      expect(await claims()).toHaveLength(1);
    });

    it('never puts the claim id in an issue response or a log line', async () => {
      const issue = await make();
      const { id } = await lease({});
      const base = `/projects/${world.project.uuid}`;
      const shown = await post(harness, `${base}/issues/${issue.uuid}/show.json`, world.cookie).expect(200);
      const listed = await post(harness, `${base}/issues.json`, world.cookie).expect(200);

      expect(JSON.stringify([shown.body, listed.body])).not.toContain(id);
      expect(JSON.stringify(Object.values(harness.logger).map((spy) => (spy as jest.Mock).mock.calls))).not.toContain(id);
    });

    const names = (count: number) => Array.from({ length: count }, (_value, index) => `l${index}`);

    it.each([
      ['below 1', { claim: { leaseSeconds: 0 } }], ['above 24 h', { claim: { leaseSeconds: 86_401 } }],
      ['a fraction', { claim: { leaseSeconds: 1.5 } }], ['a string', { claim: { leaseSeconds: '60' } }],
      ['a null lease', { claim: { leaseSeconds: null } }], ['a null claim', { claim: null }], ['an array claim', { claim: [] }],
      ['21 labels', { labels: names(21) }], ['21 excluded labels', { excludeLabels: names(21) }],
      ['duplicate priority labels', { priorityLabels: ['a', 'A'] }], ['null labels', { labels: null }],
      ['a malformed epic', { epic: 'nope' }], ['a malformed repository', { repository: 'nope' }],
      ['no repository', { repository: undefined }],
    ])('answers 400 VALIDATION_FAILED for %s and claims nothing', async (_name, body) => {
      await make();

      const response = await next(body).expect(400);

      expect(response.body.error.code).toBe('VALIDATION_FAILED');
      expect(await claimedIssueIds(harness.ds)).toEqual([]);
    });
  });

  describe('access', () => {
    it('resolves the repository case-insensitively, also while it is Unavailable', async () => {
      const issue = await make();

      linkRepository(harness, world.userId, 'unavailable');

      expect(await pick({ repository: 'DarthJee/Kerghan' })).toBe(issue.uuid);
    });

    it('answers the same 404 for an unknown repository, one with no project and another user\'s', async () => {
      harness.repositories.seed(world.userId, { repositoryId: 9, githubId: 9, owner: 'darthjee', name: 'bare' });
      harness.repositories.seed(world.intruder.userId, { repositoryId: 10, githubId: 10, owner: 'them', name: 'repo' });
      await seedProject(harness.ds, world.intruder.userId, { repositoryId: 10 });

      const bodies = [];

      for (const repository of ['darthjee/nothing', 'darthjee/bare', 'them/repo']) {
        const { error } = (await next({ repository }).expect(404)).body;

        bodies.push({ code: error.code, message: error.message });
      }

      expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);
      expect(bodies[0].code).toBe('NOT_FOUND');
    });

    it('answers 404 Issue not found for a missing or foreign epic', async () => {
      for (const epic of [MISSING, world.intruder.issueUuid]) {
        const { error } = (await next({ epic, claim: {} }).expect(404)).body;

        expect(error.message).toBe('Issue not found');
      }
    });

    it('refuses past the window with 429, claiming nothing', async () => {
      const issue = await make();
      const limiter = harness.get(IssueNextRateLimiter);

      limiter.consume(world.userId, 50 - 1);
      await next().expect(200);

      const response = await next({ claim: {} }).expect(429);

      expect(response.body.error).toMatchObject({ code: 'ISSUE_NEXT_RATE_LIMITED', retryAfterSeconds: 60 });
      expect(response.headers['retry-after']).toBe('60');
      expect(await claimedIssueIds(harness.ds)).not.toContain(issue.id);
    });
  });
});
