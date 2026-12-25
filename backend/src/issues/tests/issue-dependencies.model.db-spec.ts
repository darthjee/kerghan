import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';
import { IssueDependencyCounts } from '../issue-dependency-counts.js';
import { IssueDependencyStore } from '../issue-dependency-store.js';
import { IssuesEventsListener } from '../issues-events.listener.js';
import { IssuesService } from '../issues.service.js';
import { ProjectsService } from '../projects.service.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from './support/issues-db-harness.js';
import { seedDependency, seedIssue, seedProject, type SeededProject } from './support/issues-seeds.js';

const DUPLICATE = { code: 'ER_DUP_ENTRY' };

describe('issues_dependencies (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let issuesService: IssuesService;
  let projectsService: ProjectsService;
  let listener: IssuesEventsListener;
  let store: IssueDependencyStore;
  let counts: IssueDependencyCounts;
  let userId: number;
  let project: SeededProject;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
    issuesService = harness.get(IssuesService);
    projectsService = harness.get(ProjectsService);
    listener = harness.get(IssuesEventsListener);
    store = harness.get(IssueDependencyStore);
    counts = harness.get(IssueDependencyCounts);
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    userId = await seedUser(harness.ds, 'owner');
    project = await seedProject(harness.ds, userId);
  });

  const dependencyCount = async (): Promise<number> => {
    const rows: Array<{ total: string }> = await harness.ds.query('SELECT COUNT(*) AS total FROM issues_dependencies');

    return Number(rows[0].total);
  };

  it('rejects a duplicate (blocked_issue_id, blocking_issue_id) pair', async () => {
    const blocked = await seedIssue(harness.ds, project.id);
    const blocking = await seedIssue(harness.ds, project.id);

    await seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: blocking.id });

    await expect(seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: blocking.id })).rejects.toMatchObject(DUPLICATE);
  });

  it('accepts the same pair reversed (A blocked by B, B blocked by A): no cycle detection in v1', async () => {
    const a = await seedIssue(harness.ds, project.id);
    const b = await seedIssue(harness.ds, project.id);

    await seedDependency(harness.ds, { blockedIssueId: a.id, blockingIssueId: b.id });

    await expect(seedDependency(harness.ds, { blockedIssueId: b.id, blockingIssueId: a.id })).resolves.toBeDefined();
  });

  it('accepts a dependency between issues of two different projects of the same user', async () => {
    const other = await seedProject(harness.ds, userId);
    const blocked = await seedIssue(harness.ds, project.id);
    const blocking = await seedIssue(harness.ds, other.id);

    await expect(seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: blocking.id })).resolves.toBeDefined();
  });

  it('computes blockedByCount/blockingCount matching the row counts exactly', async () => {
    const a = await seedIssue(harness.ds, project.id);
    const b = await seedIssue(harness.ds, project.id);
    const c = await seedIssue(harness.ds, project.id);

    // a is blocked by b and c; a blocks nothing; b blocks a and is blocked by nothing.
    await seedDependency(harness.ds, { blockedIssueId: a.id, blockingIssueId: b.id });
    await seedDependency(harness.ds, { blockedIssueId: a.id, blockingIssueId: c.id });

    const result = await counts.forIssues([a.id, b.id, c.id]);

    expect(result.get(a.id)).toEqual({ blockedByCount: 2, blockingCount: 0 });
    expect(result.get(b.id)).toEqual({ blockedByCount: 0, blockingCount: 1 });
    expect(result.get(c.id)).toEqual({ blockedByCount: 0, blockingCount: 1 });
  });

  it('reads blockedByCount/blockingCount on the issue object after an edit (show.json shape)', async () => {
    const a = await seedIssue(harness.ds, project.id);
    const b = await seedIssue(harness.ds, project.id);

    await seedDependency(harness.ds, { blockedIssueId: a.id, blockingIssueId: b.id });

    const response = await issuesService.show(userId, project.uuid, a.uuid);

    expect(response).toMatchObject({ blockedByCount: 1, blockingCount: 0 });
  });

  it('cascades the dependency row when either side of a single issue is deleted', async () => {
    const blocked = await seedIssue(harness.ds, project.id);
    const blocking = await seedIssue(harness.ds, project.id);
    const bystander = await seedIssue(harness.ds, project.id);

    await seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: bystander.id });

    await issuesService.delete(userId, project.uuid, blocked.uuid);

    expect(await dependencyCount()).toBe(0);
    await expect(issuesService.delete(userId, project.uuid, blocking.uuid)).resolves.toEqual({});
  });

  it('cascades through a project delete, keeping another project of the same user untouched', async () => {
    const a = await seedIssue(harness.ds, project.id);
    const b = await seedIssue(harness.ds, project.id);
    const other = await seedProject(harness.ds, userId);
    const c = await seedIssue(harness.ds, other.id);
    const d = await seedIssue(harness.ds, other.id);

    await seedDependency(harness.ds, { blockedIssueId: a.id, blockingIssueId: b.id });
    await seedDependency(harness.ds, { blockedIssueId: c.id, blockingIssueId: d.id });

    await projectsService.delete(userId, project.uuid);

    expect(await harness.ds.query('SELECT id FROM issues_dependencies WHERE blocked_issue_id = ?', [a.id])).toHaveLength(0);
    expect(await harness.ds.query('SELECT id FROM issues WHERE project_id = ?', [other.id])).toHaveLength(2);
    expect(await harness.ds.query('SELECT id FROM issues_dependencies WHERE blocked_issue_id = ?', [c.id])).toHaveLength(1);
  });

  it('cascades every dependency row of a deleted user, in the same transaction as his issues and projects', async () => {
    const a = await seedIssue(harness.ds, project.id);
    const b = await seedIssue(harness.ds, project.id);

    await seedDependency(harness.ds, { blockedIssueId: a.id, blockingIssueId: b.id });

    await listener.onUserDeleted({ userId });

    expect(await harness.ds.query('SELECT id FROM issues_dependencies WHERE blocked_issue_id = ?', [a.id])).toHaveLength(0);
    expect(await harness.ds.query('SELECT id FROM issues WHERE project_id = ?', [project.id])).toHaveLength(0);
    expect(await harness.ds.query('SELECT id FROM issues_projects WHERE id = ?', [project.id])).toHaveLength(0);
  });

  it('never touches the intruder\'s dependency rows on a user.deleted cleanup of this user', async () => {
    const { intruder } = harness;
    const intruderOther = await seedIssue(harness.ds, intruder.projectId);

    await seedDependency(harness.ds, { blockedIssueId: intruder.issueId, blockingIssueId: intruderOther.id });

    await listener.onUserDeleted({ userId });

    expect(await harness.ds.query(
      'SELECT id FROM issues_dependencies WHERE blocked_issue_id = ?',
      [intruder.issueId],
    )).toHaveLength(1);
  });

  it('finds the dependency row of a pair, and lists both directions', async () => {
    const a = await seedIssue(harness.ds, project.id);
    const b = await seedIssue(harness.ds, project.id);

    await seedDependency(harness.ds, { blockedIssueId: a.id, blockingIssueId: b.id });

    expect(await store.findPair(harness.ds.manager, a.id, b.id)).not.toBeNull();
    expect(await store.findPair(harness.ds.manager, b.id, a.id)).toBeNull();
    expect(await store.listBlockedBy(harness.ds.manager, a.id)).toHaveLength(1);
    expect(await store.listBlocking(harness.ds.manager, b.id)).toHaveLength(1);
  });

  it('deletes a pair and reports whether a row existed', async () => {
    const a = await seedIssue(harness.ds, project.id);
    const b = await seedIssue(harness.ds, project.id);

    await seedDependency(harness.ds, { blockedIssueId: a.id, blockingIssueId: b.id });

    await harness.ds.transaction(async (manager) => {
      expect(await store.deleteByPair(manager, a.id, b.id)).toBe(true);
      expect(await store.deleteByPair(manager, a.id, b.id)).toBe(false);
    });
  });
});
