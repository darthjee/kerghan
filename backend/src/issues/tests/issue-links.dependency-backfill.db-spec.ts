import { IssuePendingWrite } from '../entities/issue-pending-write.entity.js';
import { ISSUES_RECONCILE_JOB } from '../jobs/issues-reconcile.job.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness } from './support/issues-http-db-harness.js';
import { seedDependency, seedIssue, seedLink } from './support/issues-seeds.js';
import { buildLinkWorld, linkApi, type LinkWorld, scriptIssue } from './support/link-fixture.js';

// Attach (import follows the same `#link` path) backfills any already-local dependency row whose
// counterpart is now also linked (`docs/agents/specs/issue-dependencies/sync.md#push-local-edge-github`),
// bumping and enqueuing a marker for it, exactly as `IssueDependenciesService#add` would.
describe('Dependency backfill on attach (real MySQL)', () => {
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
  const jobs = () => harness.workers.paramsOf(ISSUES_RECONCILE_JOB);
  const markerOf = (linkId: number) => harness.ds.getRepository(IssuePendingWrite).findOneBy({ linkId });

  it('backfills the blocked side once the attached issue (the blocking side) becomes linked', async () => {
    const blocked = await seedIssue(harness.ds, world.project.id, { title: 'Blocked' });
    const blockedLink = await seedLink(harness.ds, { userId: world.userId, issueId: blocked.id, githubIssueId: 920_001 });
    const local = await seedIssue(harness.ds, world.project.id, { title: 'Local', body: 'local body' });

    await seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: local.id });

    scriptIssue(harness, { title: 'Local', body: 'local body' });

    await api().attach(local.uuid).expect(200);

    expect(await markerOf(blockedLink.id)).toMatchObject({ revision: 1 });
    expect(jobs()).toEqual([{ linkId: blockedLink.id }]);
  });

  it('backfills the attached issue itself when it is the blocked side', async () => {
    const blocking = await seedIssue(harness.ds, world.project.id, { title: 'Blocking' });

    await seedLink(harness.ds, { userId: world.userId, issueId: blocking.id, githubIssueId: 920_002 });

    const local = await seedIssue(harness.ds, world.project.id, { title: 'Local', body: 'local body' });

    await seedDependency(harness.ds, { blockedIssueId: local.id, blockingIssueId: blocking.id });

    scriptIssue(harness, { title: 'Local', body: 'local body' });

    await api().attach(local.uuid).expect(200);

    const link = await harness.ds.query('SELECT id FROM issues_github_links WHERE issue_id = ?', [local.id]);

    expect(await markerOf(link[0].id)).toMatchObject({ revision: 1 });
    expect(jobs()).toEqual([{ linkId: link[0].id }]);
  });

  it('backfills nothing while the dependency\'s counterpart is still unlinked', async () => {
    const bystander = await seedIssue(harness.ds, world.project.id, { title: 'Bystander' });
    const local = await seedIssue(harness.ds, world.project.id, { title: 'Local', body: 'local body' });

    await seedDependency(harness.ds, { blockedIssueId: bystander.id, blockingIssueId: local.id });

    scriptIssue(harness, { title: 'Local', body: 'local body' });

    await api().attach(local.uuid).expect(200);

    expect(jobs()).toEqual([]);
  });
});
