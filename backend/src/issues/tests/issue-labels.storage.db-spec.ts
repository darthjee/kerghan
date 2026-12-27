import { DataSource } from 'typeorm';
import { UserDeletedEvent } from '../../auth/events/user-deleted.event.js';
import { IssuesCreateIssuesLabels20261227120033 } from '../../database/migrations/20261227120033-issues-create-issues-labels.js';
import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';
import { IssueGithubLink } from '../entities/issue-github-link.entity.js';
import { IssueLabelStore } from '../issue-label-store.js';
import { IssueLinksService } from '../issue-links.service.js';
import { IssuesEventsListener } from '../issues-events.listener.js';
import { IssuesService } from '../issues.service.js';
import { ProjectsService } from '../projects.service.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from './support/issues-db-harness.js';
import { seedIssue, seedLabels, seedLink, seedProject, SEED_TIME } from './support/issues-seeds.js';

describe('Issue labels storage (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let store: IssueLabelStore;
  let userId: number;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
    store = harness.get(IssueLabelStore);
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    userId = await seedUser(harness.ds, 'owner');
    await seedLabels(harness.ds, harness.intruder.issueId, 'intruder label');
  });

  const replace = (issueId: number, names: string[]): Promise<void> => harness.ds.transaction(
    (manager) => store.replace(manager, issueId, names, SEED_TIME),
  );

  const remaining = async (): Promise<string[]> => {
    const rows: Array<{ name: string }> = await harness.ds.query('SELECT name FROM issues_labels ORDER BY name_key');

    return rows.map((row) => row.name);
  };

  async function issueWithLabels(...names: string[]): Promise<{ id: number; uuid: string; project: { id: number; uuid: string } }> {
    const project = await seedProject(harness.ds, userId);
    const issue = await seedIssue(harness.ds, project.id);

    await seedLabels(harness.ds, issue.id, ...names);

    return { ...issue, project };
  }

  it('keeps accent variants as distinct labels and case variants as one', async () => {
    const issue = await issueWithLabels('café');

    await expect(seedLabels(harness.ds, issue.id, 'cafe')).resolves.toBeUndefined();
    await expect(seedLabels(harness.ds, issue.id, 'CAFÉ')).rejects.toMatchObject({ code: 'ER_DUP_ENTRY' });
  });

  it('replaces a set: collapses shared keys, takes the new spelling, orders by key', async () => {
    const issue = await issueWithLabels('bug', 'old');

    await replace(issue.id, ['zeta', 'BUG', 'Alpha', 'bug']);

    expect(await store.forIssue(issue.id)).toEqual(['Alpha', 'BUG', 'zeta']);

    await replace(issue.id, []);

    expect(await store.forIssue(issue.id)).toEqual([]);
    expect(await store.forIssue(harness.intruder.issueId)).toEqual(['intruder label']);
  });

  it('does not deadlock when two unlabelled issues are labelled at once', async () => {
    const first = await issueWithLabels();
    const second = await issueWithLabels();

    await Promise.all([replace(first.id, ['a', 'b']), replace(second.id, ['a', 'b'])]);

    expect(await store.forIssues([first.id, second.id])).toEqual(new Map([[first.id, ['a', 'b']], [second.id, ['a', 'b']]]));
  });

  it('loads many issues with one query', async () => {
    const first = await issueWithLabels('a');
    const second = await issueWithLabels('b');
    const logger = jest.spyOn(harness.get(DataSource).logger, 'logQuery');

    await store.forIssues([first.id, second.id]);

    expect(logger.mock.calls.filter(([sql]) => sql.includes('issues_labels'))).toHaveLength(1);
    logger.mockRestore();
  });

  it('deletes the labels with their issue', async () => {
    const issue = await issueWithLabels('gone with the issue');

    await harness.get(IssuesService).delete(userId, issue.project.uuid, issue.uuid);

    expect(await remaining()).toEqual(['intruder label']);
  });

  it('deletes the labels with their project', async () => {
    const issue = await issueWithLabels('gone with the project');

    await harness.get(ProjectsService).delete(userId, issue.project.uuid);

    expect(await remaining()).toEqual(['intruder label']);
  });

  it('deletes the labels on user.deleted', async () => {
    await issueWithLabels('gone with the user');

    await harness.get(IssuesEventsListener).onUserDeleted(new UserDeletedEvent(userId));

    expect(await remaining()).toEqual(['intruder label']);
  });

  it('keeps the labels on unlink, dropping base_labels with the link', async () => {
    const issue = await issueWithLabels('kept');
    const link = await seedLink(harness.ds, { userId, issueId: issue.id, baseLabels: ['kept'] });

    expect((await harness.ds.getRepository(IssueGithubLink).findOneByOrFail({ id: link.id })).baseLabels).toEqual(['kept']);

    await harness.get(IssueLinksService).unlink(userId, issue.project.uuid, issue.uuid, { discardUnsentChanges: false });

    expect(await store.forIssue(issue.id)).toEqual(['kept']);
  });

  it('clears the etag of every existing link when the migration runs', async () => {
    const issue = await issueWithLabels();
    const link = await seedLink(harness.ds, { userId, issueId: issue.id, etag: '"abc"' });
    const migration = new IssuesCreateIssuesLabels20261227120033();
    const runner = harness.ds.createQueryRunner();

    try {
      await migration.down(runner);
      await migration.up(runner);
    } finally {
      await runner.release();
    }

    const row = await harness.ds.getRepository(IssueGithubLink).findOneByOrFail({ id: link.id });

    expect(row).toMatchObject({ etag: null, baseLabels: null });
  });
});
