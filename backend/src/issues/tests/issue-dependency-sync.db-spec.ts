import { useReconcileHarness } from './support/reconcile-harness.js';
import { githubCase, SYNC_INTEGRATION, SYNC_NUMBER, uuidsOf } from './support/sync-fixture.js';
import { IssueDependency } from '../entities/issue-dependency.entity.js';
import { IssueGithubLink } from '../entities/issue-github-link.entity.js';
import { IssueDependenciesService } from '../issue-dependencies.service.js';
import { seedDependency, seedIssue, seedLink, seedProject, type SeededIssue } from './support/issues-seeds.js';

// The dependency push/pull half of the reconcile (`docs/agents/modules/issues/sync.md#dependencies`),
// on real MySQL with a scripted GitHub: `IssuesSyncService#reconcile` now also diffs the blocked
// issue's `issues_dependencies` rows, independently of the field sync's own outcome.
describe('IssuesSyncService dependency sync (real MySQL)', () => {
  const { harness, world, run, calls, scriptPut } = useReconcileHarness();

  const dependencyRow = (blockedIssueId: number, blockingIssueId: number) => harness.ds.getRepository(IssueDependency).findOneBy({
    blockedIssueId, blockingIssueId,
  });
  const linkOf = (issueId: number) => harness.ds.getRepository(IssueGithubLink).findOneByOrFail({ issueId });
  const addBlockedByCalls = () => calls().filter((call) => call.operation === 'addBlockedBy');
  const removeBlockedByCalls = () => calls().filter((call) => call.operation === 'removeBlockedBy');

  /**
   * Removes a dependency through the real service, exercising its own marker bump and the
   * best-effort removal enqueue.
   * @param issueUuid - The blocked issue's public id.
   * @param projectUuid - The blocked issue's project public id.
   * @param userId - The owner.
   * @param blocking - The blocking issue (`seedIssue`'s result).
   * @returns Nothing.
   */
  async function removeDependency(issueUuid: string, projectUuid: string, userId: number, blocking: SeededIssue): Promise<void> {
    await harness.get(IssueDependenciesService).remove(userId, projectUuid, issueUuid, { blockingIssueId: blocking.uuid });
  }

  describe('push: create', () => {
    it('pushes an unsynced edge when both sides are linked, and sets synced_at', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);

      await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_001 });
      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [900_001] });
      harness.github.scriptDependency(SYNC_INTEGRATION, 'addBlockedBy', SYNC_NUMBER, { kind: 'ok' });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(addBlockedByCalls()).toEqual([expect.objectContaining({ blockingGithubIssueId: 900_001, number: SYNC_NUMBER })]);
      expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: harness.clock.now(), syncFailedReason: null });
    });

    it('never pushes while the blocking side has no link: stays local-only', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);

      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(addBlockedByCalls()).toEqual([]);
      expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: null, syncFailedReason: null });
    });

    it('re-checks both sides at push time: skips with no failure when the blocking link was dropped meanwhile', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);
      const blockingLink = await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_002 });

      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id });
      await harness.ds.getRepository(IssueGithubLink).delete({ id: blockingLink.id });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(addBlockedByCalls()).toEqual([]);
      expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: null, syncFailedReason: null });
    });

    it('a 403 fails the edge only: sync_failed_reason is set, the link stays linked, and the field push still runs', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });
      const blocking = await seedIssue(harness.ds, w.projectId);

      await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_003 });
      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      scriptPut();
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });
      harness.github.scriptDependency(SYNC_INTEGRATION, 'addBlockedBy', SYNC_NUMBER, { kind: 'forbidden' });

      expect(await run(w, true)).toEqual({ kind: 'done' });
      expect(calls().filter((call) => call.operation === 'updateIssue')).toHaveLength(1);
      expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: null, syncFailedReason: 'forbidden' });
      expect(await linkOf(w.issueId)).toMatchObject({ status: 'linked', statusReason: null });
    });

    it('a 422 sets validation_failed once the budget is used up', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);

      await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_004 });
      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });
      harness.github.scriptDependency(SYNC_INTEGRATION, 'addBlockedBy', SYNC_NUMBER, { kind: 'unprocessable' });

      expect(await run(w, true)).toEqual({ kind: 'done' });
      expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncFailedReason: 'validation_failed' });
    });

    it('a transient failure needs a further attempt, without lastAttempt: the overall reconcile asks to retry', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);

      await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_005 });
      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });
      harness.github.scriptDependency(SYNC_INTEGRATION, 'addBlockedBy', SYNC_NUMBER, { kind: 'unavailable', reason: 'server_error' });

      expect(await run(w, false)).toEqual({ kind: 'transient' });
      expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: null, syncFailedReason: null });
    });

    it('on the job\'s last attempt, a transient failure exhausts to retries_exhausted', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);

      await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_006 });
      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });
      harness.github.scriptDependency(SYNC_INTEGRATION, 'addBlockedBy', SYNC_NUMBER, { kind: 'unavailable', reason: 'server_error' });

      expect(await run(w, true)).toEqual({ kind: 'done' });
      expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncFailedReason: 'retries_exhausted' });
    });
  });

  describe('push: removal', () => {
    it('removes a synced edge from GitHub when the local row is deleted, and the row stays gone', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);
      const uuids = await uuidsOf(harness, w);

      await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_010 });
      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id, syncedAt: harness.clock.now() });
      await removeDependency(uuids.issue, uuids.project, w.userId, blocking);

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });
      harness.github.scriptDependency(SYNC_INTEGRATION, 'removeBlockedBy', SYNC_NUMBER, { kind: 'ok' });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(removeBlockedByCalls()).toEqual([expect.objectContaining({ blockingGithubIssueId: 900_010 })]);
      expect(await dependencyRow(w.issueId, blocking.id)).toBeNull();
    });

    it('still attempts a best-effort DELETE for a row removed before it was ever confirmed synced', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);
      const uuids = await uuidsOf(harness, w);

      await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_011 });
      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id });
      await removeDependency(uuids.issue, uuids.project, w.userId, blocking);

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });
      harness.github.scriptDependency(SYNC_INTEGRATION, 'removeBlockedBy', SYNC_NUMBER, { kind: 'not_found' });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(removeBlockedByCalls()).toEqual([expect.objectContaining({ blockingGithubIssueId: 900_011 })]);
    });
  });

  describe('pull', () => {
    it('creates a local, already-synced row for a GitHub blocker that maps to one of this user\'s linked issues', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);

      await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_020 });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [900_020] });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: harness.clock.now(), syncFailedReason: null });
    });

    it('ignores a blocker whose link carries this user\'s id but whose project belongs to another user', async () => {
      const w = await world();
      const foreignProject = await seedProject(harness.ds, w.intruder.userId);
      const foreign = await seedIssue(harness.ds, foreignProject.id);

      await seedLink(harness.ds, { userId: w.userId, issueId: foreign.id, githubIssueId: 900_021 });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [900_021] });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(await dependencyRow(w.issueId, foreign.id)).toBeNull();
    });

    it('ignores a GitHub blocker that maps to no Kerghan issue at all (not representable)', async () => {
      const w = await world();

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [999_999] });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(await harness.ds.getRepository(IssueDependency).find({ where: { blockedIssueId: w.issueId } })).toEqual([]);
    });

    it('deletes a locally synced row GitHub no longer lists', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);

      await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_021 });
      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id, syncedAt: harness.clock.now() });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(await dependencyRow(w.issueId, blocking.id)).toBeNull();
    });

    it('leaves a row still pending push alone, whatever GitHub currently lists', async () => {
      const w = await world();
      const blocking = await seedIssue(harness.ds, w.projectId);

      await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id });

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: null, syncFailedReason: null });
    });

    it('never calls GET .../dependencies/blocking: the reverse direction is always a local query', async () => {
      const w = await world();

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
      harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });

      await run(w);

      expect(calls().map((call) => call.operation)).not.toContain('getBlocking');
    });
  });
});
