import { Issue } from '../entities/issue.entity.js';
import { IssueEditRateLimiter } from '../issue-edit-rate-limiter.js';
import { claimedIssueIds } from './support/claim-seeds.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness, post } from './support/issues-http-db-harness.js';
import { seedIssue, type SeededIssue } from './support/issues-seeds.js';
import { buildLinkWorld, type LinkWorld, rowCount, seedSecondProject } from './support/link-fixture.js';

// Claim release and renewal (`docs/agents/specs/next-workable-issue/next-issue.md#release`).
describe('Issue claim routes (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;
  let issue: SeededIssue;
  let claimId: string;

  const MISSING = '00000000-0000-4000-8000-000000000000';

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    world = await buildLinkWorld(harness);
    issue = await seedIssue(harness.ds, world.project.id);
    claimId = (await post(harness, '/issues/next.json', world.cookie, { repository: 'darthjee/kerghan', claim: { leaseSeconds: 60 } })
      .expect(200)).body.claim.id;
  });

  const path = (suffix: string, target = issue) => `/projects/${world.project.uuid}/issues/${target.uuid}/${suffix}`;
  const release = (body: Record<string, unknown> = {}) => post(harness, path('release.json'), world.cookie, body);
  const renew = (body: Record<string, unknown>) => post(harness, path('claim/renew.json'), world.cookie, body);

  it.each([['with its claim id', () => ({ claimId })], ['without a claim id', () => ({})]])('releases %s', async (_name, body) => {
    const response = await release(body()).expect(200);

    expect(response.body).toMatchObject({ id: issue.uuid, claim: null });
    expect(await claimedIssueIds(harness.ds)).toEqual([]);
    expect((await release().expect(409)).body.error.code).toBe('ISSUE_NOT_CLAIMED');
  });

  it('refuses another claim id with ISSUE_CLAIM_MISMATCH on both', async () => {
    expect((await release({ claimId: MISSING }).expect(409)).body.error.code).toBe('ISSUE_CLAIM_MISMATCH');
    expect((await renew({ claimId: MISSING }).expect(409)).body.error.code).toBe('ISSUE_CLAIM_MISMATCH');
    expect(await claimedIssueIds(harness.ds)).toEqual([issue.id]);
  });

  it('renews from now, keeping the claim id and leaving updated_at and the marker alone', async () => {
    const before = await harness.ds.getRepository(Issue).findOneByOrFail({ id: issue.id });

    harness.clock.advance(30_000);
    const response = await renew({ claimId: claimId.toUpperCase(), leaseSeconds: 600 }).expect(200);

    expect(response.body).toEqual({ claim: { id: claimId, expiresAt: new Date(harness.clock.now().getTime() + 600_000).toISOString() } });
    expect((await renew({ claimId }).expect(200)).body.claim.expiresAt).toBe(new Date(harness.clock.now().getTime() + 3_600_000).toISOString());
    expect((await harness.ds.getRepository(Issue).findOneByOrFail({ id: issue.id })).updatedAt).toEqual(before.updatedAt);
    expect(await rowCount(harness, 'issues_pending_writes')).toBe(0);
  });

  it('answers ISSUE_NOT_CLAIMED on both once expired', async () => {
    harness.clock.advance(60_000);

    expect((await release({ claimId }).expect(409)).body.error.code).toBe('ISSUE_NOT_CLAIMED');
    expect((await renew({ claimId }).expect(409)).body.error.code).toBe('ISSUE_NOT_CLAIMED');
  });

  it.each([{}, { claimId: 'nope' }, { claimId: MISSING, leaseSeconds: 0 }])('answers 400 to a renewal of %p', async (body) => {
    await renew(body).expect(400);
  });

  it('answers 404 for another user\'s project and for an issue of another project', async () => {
    const second = await seedSecondProject(harness, world.userId);
    const elsewhere = await seedIssue(harness.ds, second.id);

    await post(harness, path('release.json'), world.intruderCookie).expect(404);
    await post(harness, path('release.json', elsewhere), world.cookie).expect(404);
    await post(harness, path('claim/renew.json'), world.intruderCookie, { claimId }).expect(404);
    expect(await claimedIssueIds(harness.ds)).toEqual([issue.id]);
  });

  it('counts in the edit window', async () => {
    harness.get(IssueEditRateLimiter).consume(world.userId, 119);
    await renew({ claimId }).expect(200);

    expect((await release().expect(429)).body.error.code).toBe('ISSUE_EDIT_RATE_LIMITED');
    expect(await claimedIssueIds(harness.ds)).toEqual([issue.id]);
  });
});
