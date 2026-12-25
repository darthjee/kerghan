import { integrationRef } from './support/integration-refs.js';
import { TM, useReconcileHarness } from './support/reconcile-harness.js';
import { githubCase, scriptGet, SYNC_INTEGRATION, SYNC_REPOSITORY, SYNC_REPOSITORY_ID } from './support/sync-fixture.js';
import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';

// The reconcile of `docs/agents/modules/issues/sync.md#reconcile` on real MySQL, with a scripted GitHub: guards.
describe('IssuesSyncService guards (real MySQL)', () => {
  const { harness, service, world, run, state, fieldCalls: calls, scriptPut } = useReconcileHarness();

  describe('guards', () => {
    it.each([
      ['a link that does not exist', async () => 999_999],
      ['a gone link', async () => (await world({ status: 'gone', statusReason: 'deleted' })).linkId],
      ['a deleted project', async () => {
        const w = await world();

        await harness.ds.query('UPDATE issues_projects SET deleted_at = ?, deleted_token = id WHERE id = ?', [TM, w.projectId]);
        return w.linkId;
      }],
    ])('E40: is a silent no-op for %s: no call', async (_label, linkId) => {
      expect(await service.reconcile(await linkId(), { lastAttempt: false })).toEqual({ kind: 'stopped', reason: 'no_link' });
      expect(calls()).toEqual([]);
    });

    it('uses the project owner, not the link user_id, for approval, candidates and every GitHub call', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: { revision: 3 } });
      const other = await seedUser(harness.ds, 'link-user');

      await harness.ds.query("UPDATE auth_users SET status = 'pending' WHERE id = ?", [other]);
      await harness.ds.query('UPDATE issues_github_links SET user_id = ? WHERE id = ?', [other, w.linkId]);
      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      scriptPut();

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(calls().map((call) => [call.operation, call.userId, call.integrationId])).toEqual([
        ['getIssue', w.userId, SYNC_INTEGRATION],
        ['updateIssue', w.userId, SYNC_INTEGRATION],
      ]);
      expect(harness.github.calls.filter((call) => call.userId !== w.userId)).toEqual([]);
      expect(harness.repositories.calls.filter((call) => call.userId !== w.userId)).toEqual([]);
    });

    it('E24: a user that is not approved stops with no call, the marker kept', async () => {
      const w = await world({ marker: {} });

      await harness.ds.query("UPDATE auth_users SET status = 'pending' WHERE id = ?", [w.userId]);

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'not_approved' });
      expect(calls()).toEqual([]);
      expect((await state(w)).marker).not.toBeNull();
    });

    it.each([
      ['unavailable', 'unavailable' as const],
      ['dangling', null],
    ])('E26: a %s repository stops with no call, the marker and the link state kept', async (_label, status) => {
      const w = await world({ marker: {}, status: 'sync_failed', statusReason: 'forbidden' });

      if (status === null) harness.repositories.reset();
      else harness.repositories.seed(w.userId, { repositoryId: SYNC_REPOSITORY_ID, ...SYNC_REPOSITORY, status, integrationSourceIds: [SYNC_INTEGRATION] });

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'repository_unavailable' });
      expect(calls()).toEqual([]);
      expect((await state(w)).marker).not.toBeNull();
      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'forbidden' });
    });

    it('an Unknown repository is allowed', async () => {
      const w = await world();

      harness.repositories.seed(w.userId, { repositoryId: SYNC_REPOSITORY_ID, ...SYNC_REPOSITORY, status: 'unknown', integrationSourceIds: [SYNC_INTEGRATION] });
      scriptGet(harness, SYNC_INTEGRATION, githubCase());

      expect(await run(w)).toEqual({ kind: 'done' });
    });

    it('E20: no integration lists the repository: sync_failed no_credential, no call, marker kept', async () => {
      const w = await world({ marker: {}, integrations: [] });

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'credential' });
      expect(calls()).toEqual([]);
      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'no_credential' });
      expect((await state(w)).marker).not.toBeNull();
    });

    it('the only listing integration is not usable: sync_failed credential_invalid, no call', async () => {
      const w = await world();

      harness.github.setUsable(w.userId, []);
      harness.github.setIntegrations(w.userId, [integrationRef(SYNC_INTEGRATION)]);

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'credential' });
      expect(calls()).toEqual([]);
      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'credential_invalid' });
    });

    it('a handle alone is no candidate: it makes no call', async () => {
      const w = await world({ integrations: [] });

      harness.repositories.seed(w.userId, { repositoryId: SYNC_REPOSITORY_ID, ...SYNC_REPOSITORY, integrationSourceIds: [] });
      await run(w);

      expect(calls()).toEqual([]);
    });
  });
});
