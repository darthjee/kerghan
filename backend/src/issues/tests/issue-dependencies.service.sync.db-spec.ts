import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';
import { IssuePendingWrite } from '../entities/issue-pending-write.entity.js';
import { IssueDependenciesService } from '../issue-dependencies.service.js';
import { IssueDependencyStore } from '../issue-dependency-store.js';
import { ISSUES_RECONCILE_JOB } from '../jobs/issues-reconcile.job.js';
import { IssuesService } from '../issues.service.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from './support/issues-db-harness.js';
import { seedDependency, seedIssue, seedLink, seedProject, type SeededProject } from './support/issues-seeds.js';

// The marker and trigger half of `docs/agents/specs/issue-dependencies/sync.md#push-local-edge-github`:
// `add`/`remove` bump the blocked issue's existing pending-write marker and enqueue T1, exactly as
// a field edit does, and `IssueDependencyStore#backfillOnLink` finds the rows to catch up once the
// missing side links.
describe('Dependency marker bump and backfill (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let dependencies: IssueDependenciesService;
  let issues: IssuesService;
  let store: IssueDependencyStore;
  let userId: number;
  let project: SeededProject;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
    dependencies = harness.get(IssueDependenciesService);
    issues = harness.get(IssuesService);
    store = harness.get(IssueDependencyStore);
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    harness.workers.reset();
    userId = await seedUser(harness.ds, 'owner');
    project = await seedProject(harness.ds, userId);
  });

  const jobs = () => harness.workers.paramsOf(ISSUES_RECONCILE_JOB);
  const markerOf = (linkId: number) => harness.ds.getRepository(IssuePendingWrite).findOneBy({ linkId });

  describe('IssueDependenciesService#add / #remove', () => {
    it('add() bumps the blocked issue\'s marker and enqueues one reconcile when both sides are linked', async () => {
      const blocked = await seedIssue(harness.ds, project.id);
      const blockedLink = await seedLink(harness.ds, { userId, issueId: blocked.id });
      const blocking = await seedIssue(harness.ds, project.id);

      await seedLink(harness.ds, { userId, issueId: blocking.id, githubIssueId: 910_001 });
      await dependencies.add(userId, project.uuid, blocked.uuid, { blockingIssueId: blocking.uuid });

      expect(await markerOf(blockedLink.id)).toMatchObject({ revision: 1 });
      expect(jobs()).toEqual([{ linkId: blockedLink.id }]);
    });

    it('add() bumps nothing while the blocking side has no link yet: stays local-only', async () => {
      const blocked = await seedIssue(harness.ds, project.id);
      const blockedLink = await seedLink(harness.ds, { userId, issueId: blocked.id });
      const blocking = await seedIssue(harness.ds, project.id);

      await dependencies.add(userId, project.uuid, blocked.uuid, { blockingIssueId: blocking.uuid });

      expect(await markerOf(blockedLink.id)).toBeNull();
      expect(jobs()).toEqual([]);
    });

    it('remove() bumps the marker and enqueues a reconcile even for an edge that was never confirmed synced', async () => {
      const blocked = await seedIssue(harness.ds, project.id);
      const blockedLink = await seedLink(harness.ds, { userId, issueId: blocked.id });
      const blocking = await seedIssue(harness.ds, project.id);

      await seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: blocking.id });
      await dependencies.remove(userId, project.uuid, blocked.uuid, { blockingIssueId: blocking.uuid });

      expect(await markerOf(blockedLink.id)).toMatchObject({ revision: 1 });
      expect(jobs()).toEqual([{ linkId: blockedLink.id }]);
    });

    it('coalesces add()\'s marker bump with a concurrent field edit\'s: the same marker row, revision moves', async () => {
      const blocked = await seedIssue(harness.ds, project.id, { title: 'Before' });
      const blockedLink = await seedLink(harness.ds, { userId, issueId: blocked.id });
      const blocking = await seedIssue(harness.ds, project.id);

      await seedLink(harness.ds, { userId, issueId: blocking.id, githubIssueId: 910_002 });
      await dependencies.add(userId, project.uuid, blocked.uuid, { blockingIssueId: blocking.uuid });

      const afterAdd = await markerOf(blockedLink.id);

      await issues.edit(userId, project.uuid, blocked.uuid, { title: 'After' });

      const afterEdit = await markerOf(blockedLink.id);

      expect(afterAdd).toMatchObject({ revision: 1 });
      expect(afterEdit).toMatchObject({ id: afterAdd?.id, revision: 2 });
    });
  });

  describe('IssueDependencyStore#backfillOnLink', () => {
    it('bumps the blocked issue\'s marker once the blocking side gains a link', async () => {
      const blocked = await seedIssue(harness.ds, project.id);
      const blockedLink = await seedLink(harness.ds, { userId, issueId: blocked.id });
      const blocking = await seedIssue(harness.ds, project.id);

      await seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: blocking.id });
      await seedLink(harness.ds, { userId, issueId: blocking.id, githubIssueId: 910_010 });

      const linkIds = await harness.ds.transaction((manager) => store.backfillOnLink(manager, blocking.id, harness.clock.now()));

      expect(linkIds).toEqual([blockedLink.id]);
      expect(await markerOf(blockedLink.id)).toMatchObject({ revision: 1 });
    });

    it('finds nothing while the counterpart is still unlinked', async () => {
      const blocked = await seedIssue(harness.ds, project.id);

      await seedLink(harness.ds, { userId, issueId: blocked.id });

      const bystander = await seedIssue(harness.ds, project.id);

      await seedDependency(harness.ds, { blockedIssueId: bystander.id, blockingIssueId: blocked.id });

      const linkIds = await harness.ds.transaction((manager) => store.backfillOnLink(manager, blocked.id, harness.clock.now()));

      expect(linkIds).toEqual([]);
    });

    it('skips a row already synced, or already marked sync_failed: nothing is auto-corrected', async () => {
      const blocked = await seedIssue(harness.ds, project.id);
      const blockedLink = await seedLink(harness.ds, { userId, issueId: blocked.id });
      const synced = await seedIssue(harness.ds, project.id);
      const failed = await seedIssue(harness.ds, project.id);

      await seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: synced.id, syncedAt: harness.clock.now() });
      await seedDependency(harness.ds, { blockedIssueId: blocked.id, blockingIssueId: failed.id, syncFailedReason: 'forbidden' });
      await seedLink(harness.ds, { userId, issueId: synced.id, githubIssueId: 910_011 });
      await seedLink(harness.ds, { userId, issueId: failed.id, githubIssueId: 910_012 });

      const linkIds = await harness.ds.transaction((manager) => store.backfillOnLink(manager, synced.id, harness.clock.now()));

      expect(linkIds).toEqual([]);
      expect(await markerOf(blockedLink.id)).toBeNull();
    });
  });
});
