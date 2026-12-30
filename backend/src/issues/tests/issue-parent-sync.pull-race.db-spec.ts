import { PARENT_GITHUB_ID, parentIs, useParentSync } from './support/parent-sync-fixture.js';
import { type SyncWorld, uuidsOf } from './support/sync-fixture.js';
import { deferred } from '../../integrations/tests/support/no-network-guard.js';
import { IssueSubIssue } from '../entities/issue-sub-issue.entity.js';
import { IssueLinksService } from '../issue-links.service.js';
import { IssuesAccess } from '../issues-access.js';
import { IssuesService } from '../issues.service.js';

// A side deleted or unlinked while the reconcile's parent pull is under way. Nothing sleeps: a held
// GitHub call pauses the job, the competing action runs to completion, then the call is released.
describe('IssuesSyncService parent pull races (real MySQL)', () => {
  const { harness, run, arrange, relative } = useParentSync();

  afterEach(() => jest.restoreAllMocks());

  const rows = () => harness.ds.getRepository(IssueSubIssue).count();

  async function unlink(w: SyncWorld, issueId: number): Promise<{ project: string; issue: string }> {
    const uuids = await uuidsOf(harness, { ...w, issueId });

    await harness.get(IssueLinksService).unlink(w.userId, uuids.project, uuids.issue, { discardUnsentChanges: true });

    return uuids;
  }

  async function remove(w: SyncWorld, issueId: number): Promise<void> {
    const uuids = await unlink(w, issueId);

    await harness.get(IssuesService).delete(w.userId, uuids.project, uuids.issue);
  }

  /** Runs `action` while the job waits for GitHub's parent, then lets the call answer. */
  async function during(w: SyncWorld, action: () => Promise<unknown>): Promise<void> {
    const arrival = deferred<void>();
    const release = deferred<void>();
    const original = harness.github.getParentIssue.bind(harness.github);

    jest.spyOn(harness.github, 'getParentIssue').mockImplementation(async (...args) => {
      arrival.resolve();
      await release.promise;

      return original(...args);
    });

    const finished = run(w);

    await arrival.promise;
    await action();
    release.resolve();
    await finished;
  }

  it.each([
    ['the sub-issue is deleted', 'child', remove],
    ['the sub-issue is unlinked', 'child', unlink],
    ['the parent is deleted', 'parent', remove],
    ['the parent is unlinked', 'parent', unlink],
  ] as const)('writes no row when %s during the GitHub call', async (_label, side, action) => {
    const w = await arrange(parentIs(PARENT_GITHUB_ID));
    const parent = await relative(w, PARENT_GITHUB_ID);

    await during(w, () => action(w, side === 'child' ? w.issueId : parent.id));

    expect(await rows()).toBe(0);
  });

  it.each([
    ['deleted', remove],
    ['unlinked', unlink],
  ] as const)('inserts nothing for a parent mapped but then %s', async (_label, action) => {
    const w = await arrange(parentIs(PARENT_GITHUB_ID));
    const parent = await relative(w, PARENT_GITHUB_ID);

    await action(w, parent.id);
    // The lookup answers as it would have just before the parent went away.
    jest.spyOn(harness.get(IssuesAccess), 'findOwnIssueIdByGithubId').mockResolvedValue(parent.id);

    expect(await run(w)).toEqual({ kind: 'done' });
    expect(await rows()).toBe(0);
  });
});
