import { EARLIER, PUT_AT, useReconcileHarness } from './support/reconcile-harness.js';
import { githubCase, scriptGet, SYNC_INTEGRATION, SYNC_NUMBER, SYNC_REPOSITORY, SYNC_REPOSITORY_ID } from './support/sync-fixture.js';
import {
  forbidden, githubIssue, issueGone, issueMoved, issuePage, issueRenamed, notFound, serverError, unauthorized,
} from '../../integrations/tests/support/github-builders.js';

// The reconcile of `docs/agents/modules/issues/sync.md#reconcile` on real MySQL, with a scripted GitHub: GitHub answers.
describe('IssuesSyncService GitHub answers (real MySQL)', () => {
  const { harness, world, run, state, fieldCalls: calls, puts, scriptPut } = useReconcileHarness();

  describe('transient failures and exhaustion', () => {
    it('answers transient and writes no state until the last attempt', async () => {
      const w = await world({ marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, serverError());

      expect(await run(w)).toEqual({ kind: 'transient' });
      expect((await state(w)).link.status).toBe('linked');
    });

    it('E18: the last attempt sets sync_failed retries_exhausted and keeps the marker', async () => {
      const w = await world({ marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, serverError());

      expect(await run(w, true)).toEqual({ kind: 'stopped', reason: 'retries_exhausted' });
      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'retries_exhausted' });
      expect((await state(w)).marker).not.toBeNull();
    });

    it('an unclassifiable 301 is transient, never gone', async () => {
      const w = await world();

      scriptGet(harness, SYNC_INTEGRATION, { kind: 'unavailable', reason: 'redirect' });

      expect(await run(w)).toEqual({ kind: 'transient' });
      expect((await state(w)).link.status).toBe('linked');
    });

    it('the last attempt succeeding sets no failure', async () => {
      const w = await world();

      scriptGet(harness, SYNC_INTEGRATION, githubCase());

      expect(await run(w, true)).toEqual({ kind: 'done' });
    });
  });

  describe('404, 410 and the E22 probe', () => {
    it.each([['404', notFound()], ['410', issueGone()]])('a %s with a passing probe makes the link gone (deleted) and discards the marker', async (_label, answer) => {
      const w = await world({ marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, answer);
      harness.github.script(SYNC_INTEGRATION, 'probeIssues', 0, issuePage([]));

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'gone' });

      const { link, marker } = await state(w);

      expect(link).toMatchObject({ status: 'gone', statusReason: 'deleted' });
      expect(marker).toBeNull();
      expect(calls().map((call) => call.operation)).toEqual(['getIssue', 'probeIssues']);
    });

    it.each([['403', forbidden()], ['404', notFound()]])('a 404 whose probe fails with %s is access lost: sync_failed forbidden', async (_label, probe) => {
      const w = await world({ marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, notFound());
      harness.github.script(SYNC_INTEGRATION, 'probeIssues', 0, probe);

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'credential' });
      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'forbidden' });
      expect((await state(w)).marker).not.toBeNull();
    });

    it('a 404 whose probe fails with 401 is credential_invalid', async () => {
      const w = await world();

      scriptGet(harness, SYNC_INTEGRATION, notFound());
      harness.github.script(SYNC_INTEGRATION, 'probeIssues', 0, unauthorized());

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'credential' });
      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'credential_invalid' });
    });

    it('the probe uses the same candidate that got the 404, and does not fall back', async () => {
      const w = await world({ integrations: [41, 42] });

      scriptGet(harness, 41, notFound());
      harness.github.script(41, 'probeIssues', 0, forbidden());

      await run(w);

      expect(calls().map((call) => [call.operation, call.integrationId])).toEqual([['getIssue', 41], ['probeIssues', 41]]);
    });

    it('E2: a transfer makes the link gone (moved)', async () => {
      const w = await world({ marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, issueMoved());

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'gone' });
      expect((await state(w)).link).toMatchObject({ status: 'gone', statusReason: 'moved' });
      expect((await state(w)).marker).toBeNull();
    });

    it('a PATCH that finds the issue deleted goes through the same probe', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      harness.github.script(SYNC_INTEGRATION, 'updateIssue', SYNC_NUMBER, notFound());
      harness.github.script(SYNC_INTEGRATION, 'probeIssues', 0, issuePage([]));

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'gone' });
      expect((await state(w)).link.status).toBe('gone');
    });
  });

  describe('E65: a rename', () => {
    it('is handed to Repositories on a GET, with no state change', async () => {
      const w = await world();
      const renamed = githubIssue({ number: SYNC_NUMBER, title: 'T', body: 'B', updatedAt: EARLIER });

      scriptGet(harness, SYNC_INTEGRATION, issueRenamed({ ...SYNC_REPOSITORY }, SYNC_NUMBER, renamed, { owner: 'darthjee', name: 'kerghan-renamed' }));

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(harness.repositories.calls.filter((call) => call.method === 'applyRename').map((call) => call.args))
        .toEqual([[SYNC_REPOSITORY_ID, { owner: 'darthjee', name: 'kerghan-renamed' }]]);
      expect((await state(w)).link.status).toBe('linked');
    });

    it('is followed by the PATCH, which addresses the new name', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });
      const renamed = githubIssue({ number: SYNC_NUMBER, title: 'T', body: 'B', updatedAt: EARLIER });

      scriptGet(harness, SYNC_INTEGRATION, issueRenamed({ ...SYNC_REPOSITORY }, SYNC_NUMBER, renamed, { owner: 'darthjee', name: 'new-name' }));
      scriptPut();
      await run(w);

      expect(puts()[0].repo).toEqual({ ...SYNC_REPOSITORY, name: 'new-name' });
    });

    it('is handed over from a PATCH answer too', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });
      const updated = githubIssue({ number: SYNC_NUMBER, updatedAt: PUT_AT });

      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      harness.github.script(SYNC_INTEGRATION, 'updateIssue', SYNC_NUMBER, issueRenamed({ ...SYNC_REPOSITORY }, SYNC_NUMBER, updated, { owner: 'o', name: 'n' }));

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(harness.repositories.callsOf('applyRename')).toBe(1);
    });
  });
});
