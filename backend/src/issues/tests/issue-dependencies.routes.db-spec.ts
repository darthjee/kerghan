import { IssueDependency } from '../entities/issue-dependency.entity.js';
import { IssueEditRateLimiter } from '../issue-edit-rate-limiter.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness, post } from './support/issues-http-db-harness.js';
import { seedDependency, seedIssue, seedLink, seedProject, type SeededIssue } from './support/issues-seeds.js';
import { buildLinkWorld, linkApi, type LinkWorld } from './support/link-fixture.js';

// The four "blocked by" routes (`docs/agents/backend/routes/issues/dependencies.md`): the order of
// checks, the dependency object with its derived `syncState`, and the additive counts.
describe('Issue dependency routes (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;
  let blocked: SeededIssue;
  let blocking: SeededIssue;

  const MISSING = '00000000-0000-4000-8000-000000000000';

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    world = await buildLinkWorld(harness);
    blocked = await seedIssue(harness.ds, world.project.id, { title: 'Blocked' });
    blocking = await seedIssue(harness.ds, world.project.id, { title: 'Blocking' });
  });

  const base = (issueUuid: string) => `/projects/${world.project.uuid}/issues/${issueUuid}`;
  const list = (issueUuid: string, route = 'blocked-by') => post(harness, `${base(issueUuid)}/${route}.json`, world.cookie);
  const add = (issueUuid: string, blockingIssueId: string) => post(harness, `${base(issueUuid)}/blocked-by/add.json`, world.cookie, { blockingIssueId });
  const remove = (issueUuid: string, blockingIssueId: string) => post(harness, `${base(issueUuid)}/blocked-by/remove.json`, world.cookie, { blockingIssueId });
  const rows = () => harness.ds.getRepository(IssueDependency).find();
  const link = (issue: SeededIssue, githubIssueId: number) => seedLink(harness.ds, { userId: world.userId, issueId: issue.id, githubIssueId });

  const entryFor = (issue: SeededIssue, title: string, syncState: string, syncFailedReason: string | null = null) => ({
    issue: { id: issue.uuid, title, state: 'open', projectId: world.project.uuid },
    createdAt: expect.any(String),
    syncState,
    syncFailedReason,
  });

  it('add answers the refreshed list and count, with exactly the documented members', async () => {
    const response = await add(blocked.uuid, blocking.uuid).expect(200);

    expect(response.body).toEqual({ blockedBy: [entryFor(blocking, 'Blocking', 'local')], blockedByCount: 1 });
    expect((await list(blocked.uuid).expect(200)).body).toEqual({ blockedBy: [entryFor(blocking, 'Blocking', 'local')] });
    expect((await list(blocking.uuid, 'blocking').expect(200)).body).toEqual({ blocking: [entryFor(blocked, 'Blocked', 'local')] });
  });

  it('the counts follow add and remove on show.json and on the list', async () => {
    const counts = async (issueUuid: string) => (await post(harness, `${base(issueUuid)}/show.json`, world.cookie).expect(200)).body;

    await add(blocked.uuid, blocking.uuid).expect(200);

    expect(await counts(blocked.uuid)).toMatchObject({ blockedByCount: 1, blockingCount: 0 });
    expect(await counts(blocking.uuid)).toMatchObject({ blockedByCount: 0, blockingCount: 1 });

    const listed = await post(harness, `/projects/${world.project.uuid}/issues.json`, world.cookie).expect(200);

    expect(listed.body.issues).toEqual(expect.arrayContaining([expect.objectContaining({ id: blocked.uuid, blockedByCount: 1 })]));

    expect((await remove(blocked.uuid, blocking.uuid).expect(200)).body).toEqual({ blockedBy: [], blockedByCount: 0 });
    expect(await counts(blocking.uuid)).toMatchObject({ blockedByCount: 0, blockingCount: 0 });
  });

  it('accepts a blocker from another project of the same user', async () => {
    const other = await seedProject(harness.ds, world.userId);
    const elsewhere = await seedIssue(harness.ds, other.id, { title: 'Elsewhere' });

    const response = await add(blocked.uuid, elsewhere.uuid).expect(200);

    expect(response.body.blockedBy[0].issue).toMatchObject({ id: elsewhere.uuid, projectId: other.uuid });
  });

  it('a foreign blocker reads exactly like a missing one, and writes nothing', async () => {
    const intruders = await harness.ds.query('SELECT uuid FROM issues WHERE project_id = ?', [world.intruder.projectId]);

    for (const id of [MISSING, intruders[0].uuid as string]) {
      const added = await add(blocked.uuid, id).expect(404);
      const removed = await remove(blocked.uuid, id).expect(404);

      expect(added.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Issue not found' });
      expect(removed.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Issue not found' });
    }

    await add(MISSING, MISSING).expect(404);
    expect(await rows()).toEqual([]);
  });

  it('refuses a self reference before any row is written', async () => {
    const response = await add(blocked.uuid, blocked.uuid).expect(422);

    expect(response.body.error.code).toBe('ISSUE_SELF_DEPENDENCY');
    expect(await rows()).toEqual([]);
  });

  it('refuses a duplicate with its meta, and a removal of a pair that is not a row', async () => {
    await add(blocked.uuid, blocking.uuid).expect(200);

    const duplicate = await add(blocked.uuid, blocking.uuid).expect(409);

    expect(duplicate.body.error).toMatchObject({
      code: 'ISSUE_DEPENDENCY_ALREADY_EXISTS', meta: { issueId: blocked.uuid, blockingIssueId: blocking.uuid },
    });
    expect((await remove(blocking.uuid, blocked.uuid).expect(409)).body.error.code).toBe('ISSUE_DEPENDENCY_NOT_FOUND');
    expect(await rows()).toHaveLength(1);
  });

  it('refuses a malformed blockingIssueId with 400', async () => {
    await add(blocked.uuid, 'nope').expect(400);
  });

  it('shares the edit rate limit bucket', async () => {
    const limiter = harness.get(IssueEditRateLimiter);

    while (limiter.consume(world.userId, 1).allowed);

    expect((await add(blocked.uuid, blocking.uuid).expect(429)).body.error.code).toBe('ISSUE_EDIT_RATE_LIMITED');
    expect((await remove(blocked.uuid, blocking.uuid).expect(429)).body.error.code).toBe('ISSUE_EDIT_RATE_LIMITED');
  });

  it.each([
    ['both linked, not yet pushed', true, true, {}, 'pending', null],
    ['both linked and pushed', true, true, { syncedAt: new Date('2026-01-01T00:00:00Z') }, 'synced', null],
    ['both linked and failed', true, true, { syncFailedReason: 'forbidden' }, 'failed', 'forbidden'],
    ['only the blocked side linked', true, false, {}, 'local', null],
    ['only the blocking side linked', false, true, {}, 'local', null],
  ])('derives syncState: %s', async (_case, blockedLinked, blockingLinked, state, syncState, reason) => {
    if (blockedLinked) await link(blocked, 930_001);
    if (blockingLinked) await link(blocking, 930_002);

    await seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: blocking.id, ...state });

    expect((await list(blocked.uuid).expect(200)).body.blockedBy).toEqual([entryFor(blocking, 'Blocking', syncState, reason)]);
  });

  it('unlinking one side makes the edge local again, so that a later link pushes it anew', async () => {
    await link(blocked, 930_003);
    await link(blocking, 930_004);
    await seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: blocking.id, syncedAt: new Date('2026-01-01T00:00:00Z') });

    await linkApi(harness, world).unlink(blocking.uuid).expect(200);

    expect(await rows()).toEqual([expect.objectContaining({ syncedAt: null, syncFailedReason: null })]);
  });
});
