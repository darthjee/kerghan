import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueLabelStore } from '../issue-label-store.js';
import { IssueSyncTrigger } from '../issue-sync-trigger.js';
import { IssuesService } from '../issues.service.js';
import { snapshotIntruder } from './support/intruder-baseline.js';
import { buildIssuesDbHarness, HARNESS_START, type IssuesDbHarness } from './support/issues-db-harness.js';
import { seedIssue, seedLabels, seedLink, seedProject, SEED_TIME, type SeededIssue, type SeededProject } from './support/issues-seeds.js';

describe('IssuesService labels (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let service: IssuesService;
  let userId: number;
  let project: SeededProject;
  let issue: SeededIssue;
  let trigger: jest.SpyInstance;
  let run = 0;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
    service = harness.get(IssuesService);
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    jest.restoreAllMocks();
    trigger = jest.spyOn(harness.get(IssueSyncTrigger), 'afterCommit');
    userId = await seedUser(harness.ds, 'owner');
    project = await seedProject(harness.ds, userId);
    issue = await seedIssue(harness.ds, project.id, { title: 'old' });
    run += 1;
    harness.clock.set(new Date(HARNESS_START.getTime() + run * 3_600_000 + 123));
  });

  const stored = (): Promise<Issue> => harness.ds.getRepository(Issue).findOneByOrFail({ id: issue.id });
  const names = (): Promise<string[]> => harness.get(IssueLabelStore).forIssue(issue.id);
  const markers = (): Promise<Array<{ revision: number }>> => harness.ds.query(
    'SELECT revision FROM issues_pending_writes WHERE link_id <> ?', [harness.intruder.linkId],
  );
  const edit = (input: Parameters<IssuesService['edit']>[3]) => service.edit(userId, project.uuid, issue.uuid, input);
  const link = (status = 'linked') => seedLink(harness.ds, { userId, issueId: issue.id, status });

  it('creates with labels, ordered by key, and an empty list without them', async () => {
    const created = await service.create(userId, project.uuid, { title: 't', body: null, state: 'open', labels: ['b', 'A'] });
    const plain = await service.create(userId, project.uuid, { title: 'u', body: null, state: 'open' });

    expect(created.labels).toEqual(['A', 'b']);
    expect(plain.labels).toEqual([]);
    expect((await service.show(userId, project.uuid, created.id)).labels).toEqual(['A', 'b']);
  });

  it('replaces the set, clears it with [] and leaves it when omitted', async () => {
    expect((await edit({ labels: ['z', 'a'] })).labels).toEqual(['a', 'z']);
    expect((await edit({ title: 'new' })).labels).toEqual(['a', 'z']);
    expect((await edit({ labels: ['m', 'z'] })).labels).toEqual(['m', 'z']);
    expect((await edit({ labels: [] })).labels).toEqual([]);
    expect(await names()).toEqual([]);
  });

  it('updates updated_at on a label-only change and bumps the marker with one trigger per edit', async () => {
    const { id: linkId } = await link();

    await edit({ labels: ['a'] });
    expect((await stored()).updatedAt).toEqual(harness.clock.now());
    expect(await markers()).toEqual([{ revision: 1 }]);

    await edit({ labels: ['a', 'b'] });
    expect(await markers()).toEqual([{ revision: 2 }]);
    expect(trigger.mock.calls).toEqual([[[linkId]], [[linkId]]]);
  });

  it.each([
    ['the same set', ['a', 'B']],
    ['a reordered set', ['B', 'a']],
    ['a case change only', ['A', 'b']],
  ])('writes nothing for %s: no update, no marker, no trigger (E12)', async (_label, labels) => {
    await seedLabels(harness.ds, issue.id, 'a', 'B');
    await link();

    const result = await edit({ labels });

    expect(result.labels).toEqual(['a', 'B']);
    expect((await stored()).updatedAt).toEqual(SEED_TIME);
    expect(await markers()).toEqual([]);
    expect(trigger).not.toHaveBeenCalled();
  });

  it('edits a gone link locally only', async () => {
    await link('gone');

    await edit({ labels: ['a'] });

    expect(await names()).toEqual(['a']);
    expect(await markers()).toEqual([]);
    expect(trigger).not.toHaveBeenCalled();
  });

  it('bumps the marker in the same transaction as the labels', async () => {
    await link();
    jest.spyOn(harness.get(IssueLabelStore), 'replace').mockRejectedValueOnce(new Error('boom'));

    await expect(edit({ labels: ['a'] })).rejects.toThrow('boom');

    expect((await stored()).updatedAt).toEqual(SEED_TIME);
    expect(await markers()).toEqual([]);
  });

  it('lists each row\'s labels with one query per page', async () => {
    const other = await seedIssue(harness.ds, project.id, { title: 'other' });

    await seedLabels(harness.ds, issue.id, 'x');
    await seedLabels(harness.ds, other.id, 'y');

    const query = jest.spyOn(harness.ds.logger, 'logQuery');
    const page = await service.list(userId, project.uuid, { page: 1, perPage: 50, state: 'all', search: '' });

    expect(page.issues.map((row) => row.labels).sort()).toEqual([['x'], ['y']]);
    expect(query.mock.calls.filter(([sql]) => sql.includes('issues_labels'))).toHaveLength(1);
  });

  it('never reads or writes another user\'s labels', async () => {
    const { intruder } = harness;

    await seedLabels(harness.ds, intruder.issueId, 'theirs');

    const before = await snapshotIntruder(harness.ds, intruder);
    const attempt = service.edit(userId, project.uuid, intruder.issueUuid, { labels: ['mine'] });

    await expect(attempt).rejects.toMatchObject({ response: { message: 'Issue not found' } });
    await expect(service.edit(userId, intruder.projectUuid, intruder.issueUuid, { labels: [] }))
      .rejects.toMatchObject({ response: { message: 'Project not found' } });
    expect(await snapshotIntruder(harness.ds, intruder)).toEqual(before);
    expect(await harness.get(IssueLabelStore).forIssue(intruder.issueId)).toEqual(['theirs']);
  });
});
