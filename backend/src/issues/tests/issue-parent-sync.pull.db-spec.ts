import { seedIssue, seedLink, seedSubIssue, SEED_TIME } from './support/issues-seeds.js';
import { PARENT_NUMBER, PARENT_GITHUB_ID, OTHER_GITHUB_ID, NONE, parentIs, useParentSync } from './support/parent-sync-fixture.js';
import { SYNC_INTEGRATION, SYNC_NUMBER } from './support/sync-fixture.js';
// The parent pull of the reconcile (`docs/agents/specs/next-workable-issue/sub-issues.md#github-sync`).
describe('IssuesSyncService parent pull (real MySQL)', () => {
  const {
    harness, run, rowOf, queue, callsOf, script, arrange, relative, attach,
  } = useParentSync();

  describe('pull', () => {
    it('creates a synced row for a parent that is one of the user\'s linked issues', async () => {
      const w = await arrange(parentIs(PARENT_GITHUB_ID));
      const parent = await relative(w, PARENT_GITHUB_ID);

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(await rowOf(w.issueId)).toMatchObject({ parentIssueId: parent.id, syncedAt: harness.clock.now() });
    });

    it('also pulls after a 304', async () => {
      const w = await arrange(parentIs(PARENT_GITHUB_ID));
      const parent = await relative(w, PARENT_GITHUB_ID);

      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, { kind: 'not_modified' });

      await run(w);
      expect(await rowOf(w.issueId)).toMatchObject({ parentIssueId: parent.id });
    });

    it('ignores an unmapped parent and a parent that would close a cycle', async () => {
      const w = await arrange(parentIs(999_999), parentIs(PARENT_GITHUB_ID));
      const below = await relative(w, PARENT_GITHUB_ID);

      await run(w);
      expect(await rowOf(w.issueId)).toBeNull();

      await seedSubIssue(harness.ds, { parentIssueId: w.issueId, childIssueId: below.id });
      await run(w);
      expect(await rowOf(w.issueId)).toBeNull();
    });

    it('applies GitHub past the depth limit', async () => {
      const w = await arrange(parentIs(PARENT_GITHUB_ID));
      let above = await seedIssue(harness.ds, w.projectId);

      for (let level = 0; level < 8; level += 1) {
        const next = await seedIssue(harness.ds, w.projectId);

        await seedSubIssue(harness.ds, { parentIssueId: above.id, childIssueId: next.id });
        above = next;
      }
      await seedLink(harness.ds, { userId: w.userId, issueId: above.id, githubIssueId: PARENT_GITHUB_ID });

      await run(w);
      expect(await rowOf(w.issueId)).toMatchObject({ parentIssueId: above.id });
    });

    it('removes a synced row GitHub no longer has, and moves it to GitHub\'s new parent', async () => {
      const w = await arrange(parentIs(OTHER_GITHUB_ID), NONE);
      const former = await relative(w, PARENT_GITHUB_ID);
      const next = await relative(w, OTHER_GITHUB_ID, w.projectId, 78);

      await attach(w, former, { syncedAt: SEED_TIME });

      await run(w);
      expect(await rowOf(w.issueId)).toMatchObject({ parentIssueId: next.id });

      await run(w);
      expect(await rowOf(w.issueId)).toBeNull();
    });

    it.each([
      ['pending', {}],
      ['failed', { syncFailedReason: 'validation_failed' }],
    ])('leaves a %s local parent alone', async (_label, extra) => {
      const w = await arrange(parentIs(OTHER_GITHUB_ID));
      const local = await relative(w, null);

      await relative(w, OTHER_GITHUB_ID, w.projectId, 78);
      await attach(w, local, extra);

      await run(w);
      expect(await rowOf(w.issueId)).toMatchObject({ parentIssueId: local.id, syncedAt: null });
    });

    it('never recreates a pair whose removal is queued', async () => {
      const w = await arrange(parentIs(PARENT_GITHUB_ID));
      const former = await relative(w, PARENT_GITHUB_ID);

      queue().enqueue(w.issueId, former.id);
      script('removeSubIssue', PARENT_NUMBER, { kind: 'forbidden' });

      expect(await run(w)).toEqual({ kind: 'transient' });
      expect(await rowOf(w.issueId)).toBeNull();
    });

    it('removes nothing when the issue GET fails', async () => {
      const w = await arrange(NONE);

      await attach(w, await relative(w, PARENT_GITHUB_ID), { syncedAt: SEED_TIME });
      harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, { kind: 'unavailable', reason: 'server_error' });

      await run(w);
      expect(callsOf('getParentIssue')).toEqual([]);
      expect(await rowOf(w.issueId)).not.toBeNull();
    });

    it('stops at a rate-limited dependency step', async () => {
      const w = await arrange(NONE);

      script('getBlockedBy', SYNC_NUMBER, { kind: 'rate_limited', resetAt: null });

      await run(w);
      expect(callsOf('getParentIssue')).toEqual([]);
    });
  });
});
