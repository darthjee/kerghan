import { LATER, PUT_AT, useReconcileHarness } from './support/reconcile-harness.js';
import { githubCase, scriptGet, SYNC_NUMBER } from './support/sync-fixture.js';
import {
  forbidden, githubIssue, issue as issueCase, serverError, timeout, unauthorized,
} from '../../integrations/tests/support/github-builders.js';

// The reconcile of `docs/agents/modules/issues/sync.md#reconcile` on real MySQL, with a scripted GitHub: candidate walk.
describe('IssuesSyncService candidate walk (real MySQL)', () => {
  const { harness, world, run, state, fieldCalls: calls } = useReconcileHarness();

  describe('the candidate walk', () => {
    const two = () => world({ integrations: [41, 42] });

    it('falls back to the next candidate on a 401, restarting from the GET, and marks nothing failed', async () => {
      const w = await two();

      scriptGet(harness, 41, unauthorized());
      scriptGet(harness, 42, githubCase({ title: 'G', updatedAt: LATER }));

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(calls().map((call) => [call.operation, call.integrationId])).toEqual([['getIssue', 41], ['getIssue', 42]]);
      expect((await state(w)).link).toMatchObject({ status: 'linked', baseTitle: 'G' });
    });

    it('falls back on a 403 and on an unusable integration', async () => {
      const w = await world({ integrations: [41, 42, 43] });

      scriptGet(harness, 41, forbidden());
      scriptGet(harness, 42, { kind: 'integration_unusable', reason: 'status' });
      scriptGet(harness, 43, githubCase());

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(calls().map((call) => call.integrationId)).toEqual([41, 42, 43]);
    });

    it('falls back from a PATCH 403 too, restarting from the GET of the next candidate', async () => {
      const w = await world({ integrations: [41, 42], local: { title: 'L' }, base: {}, marker: {} });

      scriptGet(harness, 41, githubCase());
      harness.github.script(41, 'updateIssue', SYNC_NUMBER, forbidden());
      scriptGet(harness, 42, githubCase());
      harness.github.script(42, 'updateIssue', SYNC_NUMBER, issueCase(githubIssue({ number: SYNC_NUMBER, updatedAt: PUT_AT })));

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(calls().map((call) => [call.operation, call.integrationId])).toEqual([
        ['getIssue', 41], ['updateIssue', 41], ['getIssue', 42], ['updateIssue', 42],
      ]);
    });

    it('E21: when every candidate fails, the reason is forbidden if any answered 403', async () => {
      const w = await two();

      scriptGet(harness, 41, unauthorized());
      scriptGet(harness, 42, forbidden());

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'credential' });
      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'forbidden' });
    });

    it('E19: when every candidate answers 401, the reason is credential_invalid', async () => {
      const w = await two();

      scriptGet(harness, 41, unauthorized());
      scriptGet(harness, 42, unauthorized());

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'credential' });
      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'credential_invalid' });
    });

    it('never falls back on a timeout or a 5xx', async () => {
      const w = await two();

      scriptGet(harness, 41, timeout());
      expect(await run(w)).toEqual({ kind: 'transient' });
      scriptGet(harness, 41, serverError());
      expect(await run(w)).toEqual({ kind: 'transient' });
      expect(calls().map((call) => call.integrationId)).toEqual([41, 41]);
    });
  });
});
