import { IssueSyncCommit } from '../issue-sync-commit.js';
import { IssueSyncReader } from '../issue-sync-reader.js';
import { LATER, PUT_AT, TM, useReconcileHarness } from './support/reconcile-harness.js';

// The reconcile of `docs/agents/modules/issues/sync.md#reconcile` on real MySQL, with a scripted GitHub: commit.
describe('IssuesSyncService commit (real MySQL)', () => {
  const { harness, world, state } = useReconcileHarness();

  describe('the commit', () => {
    it('E10: an edit during the job skips every pulled field, keeps the marker and asks to run again', async () => {
      const w = await world({ marker: { revision: 1 } });
      const reader = harness.get(IssueSyncReader);
      const commit = harness.get(IssueSyncCommit);
      const subject = await reader.load(w.linkId);

      // The edit lands after the read: the issue and the marker revision move together.
      await harness.ds.query('UPDATE issues SET title = ? WHERE id = ?', ['edited', w.issueId]);
      await harness.ds.query('UPDATE issues_pending_writes SET revision = 2 WHERE link_id = ?', [w.linkId]);

      const result = await commit.apply(subject!, {
        baseValues: {},
        pulled: { title: 'from GitHub' },
        pushed: false,
        githubUpdatedAt: LATER,
        etag: 'W/"fresh"',
      });
      const { issue, link, marker } = await state(w);

      expect(result).toBe('requeue');
      expect(issue.title).toBe('edited');
      expect(link.baseTitle).toBe('T');
      expect(link.etag).toBeNull();
      expect(marker?.revision).toBe(2);
    });

    it('keeps the push effects when the pulled fields are skipped', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: { revision: 1 } });
      const subject = await harness.get(IssueSyncReader).load(w.linkId);

      await harness.ds.query('UPDATE issues_pending_writes SET revision = 2 WHERE link_id = ?', [w.linkId]);

      const result = await harness.get(IssueSyncCommit).apply(subject!, {
        baseValues: { title: 'L' },
        pulled: { body: 'G' },
        pushed: true,
        githubUpdatedAt: PUT_AT,
        etag: null,
      });
      const { issue, link } = await state(w);

      expect(result).toBe('requeue');
      expect(link).toMatchObject({ baseTitle: 'L', baseBody: 'B', githubUpdatedAt: PUT_AT });
      expect(issue.body).toBe('B');
    });

    it('a marker that appeared during a refresh (none read) skips the pulls and requeues', async () => {
      const w = await world();
      const subject = await harness.get(IssueSyncReader).load(w.linkId);

      await harness.ds.query('INSERT INTO issues_pending_writes (link_id, revision, marked_at, updated_at) VALUES (?, 1, ?, ?)', [w.linkId, TM, TM]);

      const result = await harness.get(IssueSyncCommit).apply(subject!, {
        baseValues: {}, pulled: { title: 'G' }, pushed: false, githubUpdatedAt: LATER, etag: 'W/"x"',
      });

      expect(result).toBe('requeue');
      expect((await state(w)).issue.title).toBe('T');
    });

    it('a marker cleared by another job finishes with no new job', async () => {
      const w = await world({ marker: {} });
      const subject = await harness.get(IssueSyncReader).load(w.linkId);

      await harness.ds.query('DELETE FROM issues_pending_writes WHERE link_id = ?', [w.linkId]);

      expect(await harness.get(IssueSyncCommit).apply(subject!, {
        baseValues: {}, pulled: {}, pushed: false, githubUpdatedAt: LATER, etag: null,
      })).toBe('done');
    });

    it('E1 / E32 / E44: a link unlinked or gone, or a deleted issue, mid-job writes nothing', async () => {
      const w = await world({ marker: {} });
      const subject = await harness.get(IssueSyncReader).load(w.linkId);
      const plan = { baseValues: {}, pulled: { title: 'G' }, pushed: false, githubUpdatedAt: LATER, etag: 'W/"x"' };

      await harness.ds.query("UPDATE issues_github_links SET status = 'gone', status_reason = 'deleted' WHERE id = ?", [w.linkId]);
      expect(await harness.get(IssueSyncCommit).apply(subject!, plan)).toBe('done');
      expect((await state(w)).issue.title).toBe('T');

      await harness.ds.query('DELETE FROM issues_github_links WHERE id = ?', [w.linkId]);
      expect(await harness.get(IssueSyncCommit).apply(subject!, plan)).toBe('done');

      await harness.ds.query('DELETE FROM issues WHERE id = ?', [w.issueId]);
      expect(await harness.get(IssueSyncCommit).apply(subject!, plan)).toBe('done');
    });
  });
});
