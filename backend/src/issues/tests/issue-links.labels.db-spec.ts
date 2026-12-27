import { IssueGithubLink } from '../entities/issue-github-link.entity.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueLabelStore } from '../issue-label-store.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness } from './support/issues-http-db-harness.js';
import { seedIssue, seedLabels, seedProject } from './support/issues-seeds.js';
import { buildLinkWorld, linkApi, type LinkWorld, scriptIssue } from './support/link-fixture.js';

describe('Issue import and attach labels (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    world = await buildLinkWorld(harness);
  });

  const api = () => linkApi(harness, world);
  const issueByUuid = (uuid: string): Promise<Issue> => harness.ds.getRepository(Issue).findOneByOrFail({ uuid });
  const linkOf = (issueId: number): Promise<IssueGithubLink | null> => harness.ds.getRepository(IssueGithubLink).findOneBy({ issueId });
  const labelsOf = (issueId: number): Promise<string[]> => harness.get(IssueLabelStore).forIssue(issueId);

  /** An unlinked issue with the GitHub values of `scriptIssue`, and the given labels. */
  async function seedLocal(...labels: string[]): Promise<{ id: number; uuid: string }> {
    const local = await seedIssue(harness.ds, world.project.id, { title: 'Same', body: 'same body' });

    if (labels.length > 0) await seedLabels(harness.ds, local.id, ...labels);

    return local;
  }

  const script = (labels: string[]) => scriptIssue(harness, { title: 'Same', body: 'same body', labels });

  it('imports GitHub\'s labels, with the base equal to them', async () => {
    script(['b', 'A']);

    const response = await api().importIssue().expect(201);
    const row = await issueByUuid(response.body.id as string);

    expect(response.body.labels).toEqual(['A', 'b']);
    expect(await labelsOf(row.id)).toEqual(['A', 'b']);
    expect((await linkOf(row.id))?.baseLabels).toEqual(['b', 'A']);
  });

  it('requires the confirmation when only the label sets differ, naming no label', async () => {
    const local = await seedLocal('local-secret');

    script(['remote-secret']);

    const refused = await api().attach(local.uuid).expect(409);

    expect(refused.body.error.meta).toEqual({ differences: ['labels'], updatedAt: '2026-06-01T12:00:00.000Z' });
    expect(JSON.stringify(refused.body)).not.toContain('secret');
    expect(await linkOf(local.id)).toBeNull();
    expect(await labelsOf(local.id)).toEqual(['local-secret']);

    harness.clock.advance(250);

    const response = await api().attach(local.uuid, { number: 12, confirmUpdatedAt: '2026-06-01T12:00:00.000Z' }).expect(200);

    expect(response.body.labels).toEqual(['remote-secret']);
    expect(await labelsOf(local.id)).toEqual(['remote-secret']);
    expect((await linkOf(local.id))?.baseLabels).toEqual(['remote-secret']);
    expect((await issueByUuid(local.uuid)).updatedAt).toEqual(harness.clock.now());
  });

  it('lists labels after the fields in the differences, and removes local labels GitHub lacks', async () => {
    const local = await seedLocal('local');

    scriptIssue(harness, { title: 'Remote', body: 'same body' });

    const refused = await api().attach(local.uuid).expect(409);

    expect(refused.body.error.meta.differences).toEqual(['title', 'labels']);

    await api().attach(local.uuid, { number: 12, confirmUpdatedAt: '2026-06-01T12:00:00.000Z' }).expect(200);

    expect(await labelsOf(local.id)).toEqual([]);
    expect((await linkOf(local.id))?.baseLabels).toBeNull();
  });

  it('attaches equal sets at once, taking GitHub\'s spelling without touching updatedAt', async () => {
    const local = await seedLocal('bug');

    script(['Bug']);

    await api().attach(local.uuid).expect(200);

    expect(await labelsOf(local.id)).toEqual(['Bug']);
    expect((await issueByUuid(local.uuid)).updatedAt.toISOString()).toBe('2026-06-01T12:00:00.000Z');
  });

  it('never touches another user\'s labels', async () => {
    const project = await seedProject(harness.ds, harness.intruder.userId);
    const theirs = await seedIssue(harness.ds, project.id);

    await seedLabels(harness.ds, theirs.id, 'theirs');
    script(['mine']);

    await api().attach(theirs.uuid).expect(404);

    expect(await labelsOf(theirs.id)).toEqual(['theirs']);
  });
});
