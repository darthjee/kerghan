import { snapshotIntruder } from './support/intruder-baseline.js';
import { EARLIER, LATER, PUT_AT, TM, useReconcileHarness } from './support/reconcile-harness.js';
import { githubCase, scriptGet, SYNC_INTEGRATION } from './support/sync-fixture.js';
import { notModified } from '../../integrations/tests/support/github-builders.js';

// The reconcile of `docs/agents/modules/issues/sync.md#reconcile` on real MySQL, with a scripted GitHub: reconcile.
describe('IssuesSyncService reconcile (real MySQL)', () => {
  const { harness, world, run, state, calls, puts, scriptPut } = useReconcileHarness();

  describe('the intruder', () => {
    it('never touches another user\'s project, issue, link or marker, whatever a reconcile does', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: { revision: 1 } });
      const before = await snapshotIntruder(harness.ds, w.intruder);

      scriptGet(harness, SYNC_INTEGRATION, githubCase({ title: 'G', updatedAt: LATER }));
      scriptPut();

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(await snapshotIntruder(harness.ds, w.intruder)).toEqual(before);
      expect(calls().every((call) => call.userId === w.userId)).toBe(true);
    });
  });

  describe('the L/B/G table', () => {
    it('does nothing when neither side moved, and records the sync', async () => {
      const w = await world({ etag: 'W/"old"' });

      scriptGet(harness, SYNC_INTEGRATION, githubCase({}, 'W/"g2"'));

      expect(await run(w)).toEqual({ kind: 'done' });

      const { issue, link } = await state(w);

      expect(puts()).toEqual([]);
      expect(issue).toMatchObject({ title: 'T', body: 'B', state: 'open' });
      expect(link).toMatchObject({ baseTitle: 'T', etag: 'W/"g2"', githubUpdatedAt: EARLIER, lastSyncedAt: harness.clock.now(), status: 'linked' });
    });

    it('pulls a GitHub change: the issue and the base take it, and creates no marker (E11)', async () => {
      const w = await world();

      scriptGet(harness, SYNC_INTEGRATION, githubCase({ title: 'G', body: null, state: 'closed', updatedAt: LATER }));

      expect(await run(w)).toEqual({ kind: 'done' });

      const { issue, link, marker } = await state(w);

      expect(issue).toMatchObject({ title: 'G', body: null, state: 'closed' });
      expect(issue.updatedAt).toEqual(harness.clock.now());
      expect(link).toMatchObject({ baseTitle: 'G', baseBody: null, baseState: 'closed', githubUpdatedAt: LATER });
      expect(marker).toBeNull();
      expect(puts()).toEqual([]);
    });

    it('pushes a local change as a diff, then the base takes the pushed values and the etag is cleared', async () => {
      const w = await world({ local: { title: 'L', state: 'closed' }, base: {}, marker: { revision: 3 }, etag: 'W/"old"' });

      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      scriptPut();

      expect(await run(w)).toEqual({ kind: 'done' });

      const { link, marker } = await state(w);

      expect(puts().map((call) => call.changes)).toEqual([{ title: 'L', state: 'closed' }]);
      expect(link).toMatchObject({ baseTitle: 'L', baseState: 'closed', baseBody: 'B', etag: null, githubUpdatedAt: PUT_AT, status: 'linked' });
      expect(marker).toBeNull();
    });

    it('E55: never sends state_reason or an unchanged field (a GitHub state_reason is not stored)', async () => {
      const w = await world({ local: { body: 'new body' }, base: {}, marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      scriptPut();
      await run(w);

      expect(puts().map((call) => Object.keys(call.changes ?? {}))).toEqual([['body']]);
    });

    it('sends a body emptied locally as NULL', async () => {
      const w = await world({ local: { body: null }, base: {}, marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      scriptPut();
      await run(w);

      expect(puts().map((call) => call.changes)).toEqual([{ body: null }]);
      expect((await state(w)).link.baseBody).toBeNull();
    });

    it('E8: both sides changed to the same value: no call, the base takes it, the marker clears', async () => {
      const w = await world({ local: { title: 'Same' }, base: {}, marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, githubCase({ title: 'Same' }));

      expect(await run(w)).toEqual({ kind: 'done' });

      const { link, marker } = await state(w);

      expect(puts()).toEqual([]);
      expect(link.baseTitle).toBe('Same');
      expect(marker).toBeNull();
    });

    it.each([
      ['Kerghan newer', EARLIER, 'L'],
      ['a tie', TM, 'L'],
      ['GitHub newer', LATER, 'G'],
    ])('E7, %s: the newest edit wins', async (_label, remoteAt, winner) => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: { updatedAt: TM } });

      scriptGet(harness, SYNC_INTEGRATION, githubCase({ title: 'G', updatedAt: remoteAt }));
      scriptPut();
      await run(w);

      const { issue, link, marker } = await state(w);

      expect(issue.title).toBe(winner);
      expect(link.baseTitle).toBe(winner);
      expect(puts()).toHaveLength(winner === 'L' ? 1 : 0);
      expect(marker).toBeNull();
    });

    it('a 304 means GitHub equals the base: it sends the stored etag, keeps it, and still pushes a marked local change', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {}, etag: 'W/"stored"' });

      scriptGet(harness, SYNC_INTEGRATION, notModified());
      scriptPut();

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(calls()[0]).toMatchObject({ operation: 'getIssue', etag: 'W/"stored"' });
      expect(puts()).toHaveLength(1);
      expect((await state(w)).link).toMatchObject({ baseTitle: 'L', etag: null, githubUpdatedAt: PUT_AT });
    });

    it('a 304 with no marker changes nothing but the sync time and keeps the stored etag', async () => {
      const w = await world({ etag: 'W/"stored"' });

      scriptGet(harness, SYNC_INTEGRATION, notModified());

      expect(await run(w)).toEqual({ kind: 'done' });
      expect((await state(w)).link).toMatchObject({ etag: 'W/"stored"', githubUpdatedAt: EARLIER, lastSyncedAt: harness.clock.now() });
    });

    it('E11: a push followed by a refresh creates no marker and no further push', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      scriptPut();
      await run(w);
      scriptGet(harness, SYNC_INTEGRATION, githubCase({ title: 'L', updatedAt: PUT_AT }));
      await run(w);

      expect(puts()).toHaveLength(1);
      expect((await state(w)).marker).toBeNull();
    });
  });
});
