import { unauthorized } from '../../integrations/tests/support/github-builders.js';
import { IssueSyncCommit } from '../issue-sync-commit.js';
import { IssueSyncReader } from '../issue-sync-reader.js';
import { LATER, TM, useReconcileHarness } from './support/reconcile-harness.js';
import { githubCase, scriptGet, SYNC_INTEGRATION } from './support/sync-fixture.js';

// The reconcile of `docs/agents/modules/issues/sync.md#reconcile` on real MySQL, with a scripted GitHub: sync_failed transitions.
describe('IssuesSyncService sync_failed transitions (real MySQL)', () => {
  const { harness, world, run, state, fieldCalls: calls, scriptPut } = useReconcileHarness();

  describe('sync_failed transitions', () => {
    it('a successful clear of a marker leaves sync_failed', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {}, status: 'sync_failed', statusReason: 'forbidden' });

      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      scriptPut();
      await run(w);

      expect((await state(w)).link).toMatchObject({ status: 'linked', statusReason: null });
    });

    it('a successful refresh with no marker leaves sync_failed', async () => {
      const w = await world({ status: 'sync_failed', statusReason: 'credential_invalid' });

      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      await run(w);

      expect((await state(w)).link).toMatchObject({ status: 'linked', statusReason: null });
    });

    it('a refresh never clears a failure that belongs to an unsent write', async () => {
      const w = await world({ status: 'sync_failed', statusReason: 'retries_exhausted' });
      const subject = await harness.get(IssueSyncReader).load(w.linkId);

      await harness.ds.query('INSERT INTO issues_pending_writes (link_id, revision, marked_at, updated_at) VALUES (?, 1, ?, ?)', [w.linkId, TM, TM]);
      await harness.get(IssueSyncCommit).apply(subject!, { baseValues: {}, pulled: {}, pushed: false, githubUpdatedAt: LATER, etag: null });

      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'retries_exhausted' });
    });

    it('sync_failed never blocks a job: every trigger still runs', async () => {
      const w = await world({ status: 'sync_failed', statusReason: 'forbidden' });

      scriptGet(harness, SYNC_INTEGRATION, githubCase());

      expect((await run(w)).kind).toBe('done');
      expect(calls()).toHaveLength(1);
    });

    it('the latest failure reason overwrites an earlier one', async () => {
      const w = await world({ status: 'sync_failed', statusReason: 'retries_exhausted' });

      scriptGet(harness, SYNC_INTEGRATION, unauthorized());
      await run(w);

      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'credential_invalid' });
    });
  });
});
