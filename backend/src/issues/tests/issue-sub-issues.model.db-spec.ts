import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';
import { IssueSubIssueStore } from '../issue-sub-issue-store.js';
import { IssuesEventsListener } from '../issues-events.listener.js';
import { IssuesService } from '../issues.service.js';
import { ProjectsService } from '../projects.service.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from './support/issues-db-harness.js';
import { seedIssue, seedProject, seedSubIssue, type SeededIssue, type SeededProject } from './support/issues-seeds.js';

describe('issues_sub_issues (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let store: IssueSubIssueStore;
  let userId: number;
  let project: SeededProject;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
    store = harness.get(IssueSubIssueStore);
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    userId = await seedUser(harness.ds, 'owner');
    project = await seedProject(harness.ds, userId);
  });

  const rows = async (): Promise<number> => {
    const [row]: Array<{ total: string }> = await harness.ds.query('SELECT COUNT(*) AS total FROM issues_sub_issues');

    return Number(row.total);
  };

  const family = async (): Promise<SeededIssue[]> => {
    const [root, child, grandchild] = [
      await seedIssue(harness.ds, project.id),
      await seedIssue(harness.ds, project.id),
      await seedIssue(harness.ds, project.id),
    ];

    await seedSubIssue(harness.ds, { parentIssueId: root.id, childIssueId: child.id });
    await seedSubIssue(harness.ds, { parentIssueId: child.id, childIssueId: grandchild.id });

    return [root, child, grandchild];
  };

  it('gives an issue at most one parent', async () => {
    const [root, , grandchild] = await family();

    await expect(seedSubIssue(harness.ds, { parentIssueId: root.id, childIssueId: grandchild.id }))
      .rejects.toMatchObject({ code: 'ER_DUP_ENTRY' });
  });

  it('walks the ancestors and measures the subtree', async () => {
    const [root, child, grandchild] = await family();

    expect(await store.ancestorIds(harness.ds.manager, grandchild.id)).toEqual([child.id, root.id]);
    expect(await store.subtreeHeight(harness.ds.manager, root.id)).toBe(2);
    expect(await store.subtreeHeight(harness.ds.manager, grandchild.id)).toBe(0);
    expect(await store.countChildren(harness.ds.manager, root.id)).toBe(1);
  });

  it('keeps the sub-issues of a deleted parent, without a parent', async () => {
    const [root, child, grandchild] = await family();

    await harness.get(IssuesService).delete(userId, project.uuid, child.uuid);

    expect(await rows()).toBe(0);
    await expect(harness.get(IssuesService).show(userId, project.uuid, grandchild.uuid)).resolves.toBeDefined();
    await expect(harness.get(IssuesService).show(userId, project.uuid, root.uuid)).resolves.toBeDefined();
  });

  it('cascades on a project delete, both sides', async () => {
    const other = await seedProject(harness.ds, userId);
    const parent = await seedIssue(harness.ds, other.id);
    const [root] = await family();

    await seedSubIssue(harness.ds, { parentIssueId: parent.id, childIssueId: root.id });

    await harness.get(ProjectsService).delete(userId, project.uuid);

    expect(await rows()).toBe(0);
  });

  it('cascades on user.deleted and leaves another user\'s rows', async () => {
    const { intruder } = harness;
    const theirs = await seedIssue(harness.ds, intruder.projectId);

    await seedSubIssue(harness.ds, { parentIssueId: intruder.issueId, childIssueId: theirs.id });
    await family();

    await harness.get(IssuesEventsListener).onUserDeleted({ userId });

    expect(await rows()).toBe(1);
  });
});
