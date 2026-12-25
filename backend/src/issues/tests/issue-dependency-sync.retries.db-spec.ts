import { useReconcileHarness } from './support/reconcile-harness.js';
import { githubCase, SYNC_INTEGRATION, SYNC_NUMBER, uuidsOf } from './support/sync-fixture.js';
import { blockedByListing, dependencyRefused, dependencyWritten } from '../../integrations/tests/support/github-issue-builders.js';
import { IssueDependency } from '../entities/issue-dependency.entity.js';
import { IssueGithubLink } from '../entities/issue-github-link.entity.js';
import { IssuePendingWrite } from '../entities/issue-pending-write.entity.js';
import { IssueDependenciesService } from '../issue-dependencies.service.js';
import { IssueDependencyRemovalQueue } from '../issue-dependency-removal-queue.js';
import { IssueLinksService } from '../issue-links.service.js';
import { seedDependency, seedIssue, seedLink } from './support/issues-seeds.js';

// The retry budget and rate limits of the dependency sync
// (`docs/agents/specs/issue-dependencies/sync.md#push-local-edge-github`), on real MySQL.
describe('IssuesSyncService dependency retries (real MySQL)', () => {
  const { harness, world, run, calls } = useReconcileHarness();

  const dependencyRow = (blockedIssueId: number, blockingIssueId: number) => harness.ds.getRepository(IssueDependency).findOneBy({
    blockedIssueId, blockingIssueId,
  });
  const linkOf = (issueId: number) => harness.ds.getRepository(IssueGithubLink).findOneByOrFail({ issueId });
  const markerOf = (linkId: number) => harness.ds.getRepository(IssuePendingWrite).findOneBy({ linkId });

  /**
   * A world with one pending edge, both sides linked, and the field read scripted.
   * @param githubIssueId - The blocking issue's global id.
   * @returns The world and the blocking issue.
   */
  async function pendingEdge(githubIssueId: number) {
    const w = await world({ marker: {} });
    const blocking = await seedIssue(harness.ds, w.projectId);

    await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId });
    await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id });

    harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
    harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, blockedByListing([]));

    return { w, blocking };
  }

  it('a refusal is retried within the budget, keeping the marker and the link untouched', async () => {
    const { w, blocking } = await pendingEdge(900_100);

    harness.github.scriptDependency(SYNC_INTEGRATION, 'addBlockedBy', SYNC_NUMBER, dependencyRefused(403));

    expect(await run(w, false)).toEqual({ kind: 'transient' });
    expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: null, syncFailedReason: null });
    expect(await markerOf(w.linkId)).not.toBeNull();
    expect(await linkOf(w.issueId)).toMatchObject({ status: 'linked', statusReason: null });
  });

  it('clears the marker once the edge is pushed', async () => {
    const { w } = await pendingEdge(900_101);

    harness.github.scriptDependency(SYNC_INTEGRATION, 'addBlockedBy', SYNC_NUMBER, dependencyWritten());

    expect(await run(w)).toEqual({ kind: 'done' });
    expect(await markerOf(w.linkId)).toBeNull();
  });

  it('a rate limit pauses the integration without consuming an attempt, even on the last one', async () => {
    const { w, blocking } = await pendingEdge(900_102);
    const resetAt = new Date(harness.clock.now().getTime() + 60_000);

    harness.github.scriptDependency(SYNC_INTEGRATION, 'addBlockedBy', SYNC_NUMBER, { kind: 'rate_limited', resetAt });

    expect(await run(w, true)).toEqual({ kind: 'rate_limited', until: resetAt });
    expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: null, syncFailedReason: null });
    expect(await markerOf(w.linkId)).not.toBeNull();
    expect(calls().filter((call) => call.operation === 'getBlockedBy')).toEqual([]);
  });

  it('retries a failed removal, and the pull does not bring the removed edge back meanwhile', async () => {
    const w = await world();
    const blocking = await seedIssue(harness.ds, w.projectId);
    const uuids = await uuidsOf(harness, w);

    await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId: 900_103 });
    await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id, syncedAt: harness.clock.now() });
    await harness.get(IssueDependenciesService).remove(w.userId, uuids.project, uuids.issue, { blockingIssueId: blocking.uuid });

    harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
    harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, blockedByListing([900_103]));
    harness.github.scriptDependency(
      SYNC_INTEGRATION, 'removeBlockedBy', SYNC_NUMBER, { kind: 'unavailable', reason: 'server_error' }, dependencyWritten(204),
    );

    expect(await run(w, false)).toEqual({ kind: 'transient' });
    expect(await dependencyRow(w.issueId, blocking.id)).toBeNull();

    harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, blockedByListing([]));

    expect(await run(w)).toEqual({ kind: 'done' });
    expect(calls().filter((call) => call.operation === 'removeBlockedBy')).toHaveLength(2);
  });

  it('a pull GitHub cannot answer asks for another attempt, and keeps the rows', async () => {
    const w = await world();

    harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
    harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'unavailable', reason: 'timeout' });

    expect(await run(w, false)).toEqual({ kind: 'transient' });
    expect(await run(w, true)).toEqual({ kind: 'done' });
  });

  it('a pull whose token mint is refused is not retried', async () => {
    const w = await world({ marker: {} });

    harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
    harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, { kind: 'unavailable', reason: 'unexpected' });

    expect(await run(w, false)).toEqual({ kind: 'done' });
    expect(await markerOf(w.linkId)).toBeNull();
  });

  it('a refused create GitHub already lists is synced, not failed', async () => {
    const { w, blocking } = await pendingEdge(900_104);

    harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, blockedByListing([900_104]));
    harness.github.scriptDependency(SYNC_INTEGRATION, 'addBlockedBy', SYNC_NUMBER, dependencyRefused(422));

    expect(await run(w, false)).toEqual({ kind: 'done' });
    expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: harness.clock.now(), syncFailedReason: null });
  });

  /**
   * A synced edge removed through the service, whose first `DELETE` fails, so it stays queued.
   * @param githubIssueId - The blocking issue's global id.
   * @returns The world, the public ids and the blocking issue.
   */
  async function queuedRemoval(githubIssueId: number) {
    const w = await world();
    const blocking = await seedIssue(harness.ds, w.projectId);
    const uuids = await uuidsOf(harness, w);

    await seedLink(harness.ds, { userId: w.userId, issueId: blocking.id, githubIssueId });
    await seedDependency(harness.ds, { blockedIssueId: w.issueId, blockingIssueId: blocking.id, syncedAt: harness.clock.now() });
    await harness.get(IssueDependenciesService).remove(w.userId, uuids.project, uuids.issue, { blockingIssueId: blocking.uuid });

    harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
    harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, blockedByListing([githubIssueId]));
    harness.github.scriptDependency(
      SYNC_INTEGRATION, 'removeBlockedBy', SYNC_NUMBER, { kind: 'unavailable', reason: 'server_error' }, dependencyWritten(204),
    );

    expect(await run(w, false)).toEqual({ kind: 'transient' });

    return { w, uuids, blocking };
  }

  const removeCalls = () => calls().filter((call) => call.operation === 'removeBlockedBy');

  it('adding the pair again discards its queued removal, so the new edge survives', async () => {
    const { w, uuids, blocking } = await queuedRemoval(900_105);

    await harness.get(IssueDependenciesService).add(w.userId, uuids.project, uuids.issue, { blockingIssueId: blocking.uuid });
    harness.github.scriptDependency(SYNC_INTEGRATION, 'addBlockedBy', SYNC_NUMBER, dependencyWritten());

    expect(await run(w)).toEqual({ kind: 'done' });
    expect(removeCalls()).toHaveLength(1);
    expect(await dependencyRow(w.issueId, blocking.id)).toMatchObject({ syncedAt: harness.clock.now() });
  });

  it.each(['blocked', 'blocking'])('unlinking the %s side discards its queued removals', async (side) => {
    const { w, uuids, blocking } = await queuedRemoval(side === 'blocked' ? 900_106 : 900_107);
    const issueUuid = side === 'blocked' ? uuids.issue : blocking.uuid;

    await harness.get(IssueLinksService).unlink(w.userId, uuids.project, issueUuid, { discardUnsentChanges: true });

    const issueId = side === 'blocked' ? w.issueId : blocking.id;

    await seedLink(harness.ds, { userId: w.userId, issueId, githubIssueId: side === 'blocked' ? 900_108 : 900_109, githubNumber: SYNC_NUMBER });
    harness.github.scriptDependency(SYNC_INTEGRATION, 'getBlockedBy', SYNC_NUMBER, blockedByListing([]));

    expect(harness.get(IssueDependencyRemovalQueue).pending(w.issueId)).toEqual([]);
    expect(removeCalls()).toHaveLength(1);
  });
});
