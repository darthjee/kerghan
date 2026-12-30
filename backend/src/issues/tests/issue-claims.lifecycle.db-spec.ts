import { EventEmitter2 } from '@nestjs/event-emitter';
import { claimedIssueIds, seedClaim } from './support/claim-seeds.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness, post } from './support/issues-http-db-harness.js';
import { seedIssue, seedProject, type SeededIssue } from './support/issues-seeds.js';
import { buildLinkWorld, type LinkWorld, linkApi, scriptIssue } from './support/link-fixture.js';
import { USER_DELETED, UserDeletedEvent } from '../../auth/events/user-deleted.event.js';

// When a claim ends and how it shows (`docs/agents/specs/next-workable-issue/next-issue.md#claims`):
// every path that closes an issue deletes it, as do the issue, project and user cascades.
describe('Issue claim lifecycle (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;
  let issue: SeededIssue;
  let other: SeededIssue;

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    world = await buildLinkWorld(harness);
    issue = await seedIssue(harness.ds, world.project.id);
    other = await seedIssue(harness.ds, world.project.id);
    await claim(issue);
    await claim(other);
  });

  const inAnHour = () => new Date(harness.clock.now().getTime() + 3_600_000);
  const claim = (target: SeededIssue) => seedClaim(harness.ds, target.id, inAnHour());
  const base = () => `/projects/${world.project.uuid}`;
  const call = (path: string, body: Record<string, unknown> = {}) => post(harness, `${base()}/${path}`, world.cookie, body);
  const show = async (target: SeededIssue) => (await call(`issues/${target.uuid}/show.json`).expect(200)).body;

  it('shows the expiry, never the claim id, on the issue and the listing', async () => {
    const expected = { expiresAt: inAnHour().toISOString() };

    expect((await show(issue)).claim).toEqual(expected);

    const listed = (await call('issues.json').expect(200)).body.issues as Array<{ claim: unknown }>;

    expect(listed.map((row) => row.claim)).toEqual([expected, expected]);
  });

  it('shows an expired claim as none', async () => {
    harness.clock.advance(3_600_000);

    expect((await show(issue)).claim).toBeNull();
  });

  it('is deleted by an edit that closes the issue, and kept by title and label edits', async () => {
    await call(`issues/${issue.uuid}/edit.json`, { title: 'New', labels: ['phase'] }).expect(200);
    expect(await claimedIssueIds(harness.ds)).toEqual([issue.id, other.id]);

    const closed = await call(`issues/${issue.uuid}/edit.json`, { state: 'closed' }).expect(200);

    expect(closed.body.claim).toBeNull();
    expect(await claimedIssueIds(harness.ds)).toEqual([other.id]);

    await call(`issues/${issue.uuid}/edit.json`, { state: 'open' }).expect(200);
    expect((await show(issue)).claim).toBeNull();
  });

  it('is deleted by a bulk close and kept by a bulk reopen', async () => {
    await call('issues/bulk-state.json', { issueIds: [issue.uuid], state: 'open' }).expect(200);
    expect(await claimedIssueIds(harness.ds)).toEqual([issue.id, other.id]);

    await call('issues/bulk-state.json', { issueIds: [issue.uuid], state: 'closed' }).expect(200);
    expect(await claimedIssueIds(harness.ds)).toEqual([other.id]);
  });

  it('is deleted by an attach that closes the issue', async () => {
    const github = scriptIssue(harness, { state: 'closed' });
    const api = linkApi(harness, world);
    const warned = (await api.attach(issue.uuid).expect(409)).body.error.meta.updatedAt as string;

    await api.attach(issue.uuid, { number: github.number, confirmUpdatedAt: warned }).expect(200);

    expect(await claimedIssueIds(harness.ds)).toEqual([other.id]);
  });

  it('is deleted with its issue', async () => {
    await call(`issues/${issue.uuid}/delete.json`).expect(200);

    expect(await claimedIssueIds(harness.ds)).toEqual([other.id]);
  });

  it('is deleted with its project, leaving other projects\' claims', async () => {
    const kept = await seedIssue(harness.ds, (await seedProject(harness.ds, world.userId)).id);

    await claim(kept);
    await call('delete.json').expect(200);

    expect(await claimedIssueIds(harness.ds)).toEqual([kept.id]);
  });

  it('is deleted with its user', async () => {
    await claim({ id: world.intruder.issueId, uuid: world.intruder.issueUuid });
    await harness.get(EventEmitter2).emitAsync(USER_DELETED, new UserDeletedEvent(world.userId));

    expect(await claimedIssueIds(harness.ds)).toEqual([world.intruder.issueId]);
  });
});
