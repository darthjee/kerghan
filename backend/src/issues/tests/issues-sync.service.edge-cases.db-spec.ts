import { forbidden, notFound } from '../../integrations/tests/support/github-builders.js';
import { IssuesService } from '../issues.service.js';
import { ProjectsService } from '../projects.service.js';
import { LATER, useReconcileHarness } from './support/reconcile-harness.js';
import { githubCase, scriptGet, SYNC_INTEGRATION, SYNC_NUMBER, SYNC_REPOSITORY, SYNC_REPOSITORY_ID, uuidsOf } from './support/sync-fixture.js';

// The reconcile of `docs/agents/modules/issues/sync.md#reconcile` on real MySQL, with a scripted GitHub: edge cases.
describe('IssuesSyncService edge cases (real MySQL)', () => {
  const { harness, world, run, state, fieldCalls: calls, puts, scriptPut } = useReconcileHarness();

  describe('the edge cases of docs/agents/modules/issues/edge-cases.md that the tables above do not name', () => {
    it('E5: a 403 on a push to an archived or read-only repository follows E19: the read worked, the job stops with no retry, the marker is kept', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, githubCase({ body: 'G', updatedAt: LATER }));
      harness.github.script(SYNC_INTEGRATION, 'updateIssue', SYNC_NUMBER, forbidden());

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'credential' });
      expect(calls().map((call) => call.operation)).toEqual(['getIssue', 'updateIssue']);
      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'forbidden' });
      expect((await state(w)).marker).not.toBeNull();
    });

    it('E5: reads still work once the unsent write is gone: a refresh pulls GitHub\'s change and leaves sync_failed', async () => {
      const w = await world({ status: 'sync_failed', statusReason: 'forbidden', base: {} });

      scriptGet(harness, SYNC_INTEGRATION, githubCase({ body: 'G', updatedAt: LATER }));

      expect(await run(w)).toEqual({ kind: 'done' });
      expect((await state(w)).issue.body).toBe('G');
      expect((await state(w)).link).toMatchObject({ status: 'linked', statusReason: null });
    });

    it('E9: a refresh while a marker exists pulls the field GitHub changed and never overwrites a field with an unsent edit', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, githubCase({ body: 'G', updatedAt: LATER }));
      scriptPut();

      expect(await run(w)).toEqual({ kind: 'done' });

      const { issue, link } = await state(w);

      expect(puts().map((call) => call.changes)).toEqual([{ title: 'L' }]);
      expect(issue).toMatchObject({ title: 'L', body: 'G' });
      expect(link).toMatchObject({ baseTitle: 'L', baseBody: 'G' });
    });

    it('E9: a push that fails keeps the unsent edit untouched', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, githubCase({ body: 'G', updatedAt: LATER }));
      harness.github.script(SYNC_INTEGRATION, 'updateIssue', SYNC_NUMBER, forbidden());
      await run(w);

      expect((await state(w)).issue.title).toBe('L');
      expect((await state(w)).marker).not.toBeNull();
    });

    it('E23 and E30: after the last integration is deleted the next job follows E20, and the project still reads normally', async () => {
      const w = await world({ marker: {} });
      const { project, issue } = await uuidsOf(harness, w);

      // The integration is gone, and so is its source on the repository (Repositories' own listener); no Issues hook ran.
      harness.github.setUsable(w.userId, []);
      harness.repositories.seed(w.userId, { repositoryId: SYNC_REPOSITORY_ID, ...SYNC_REPOSITORY, integrationSourceIds: [] });

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'credential' });
      expect(calls()).toEqual([]);
      expect((await state(w)).link).toMatchObject({ status: 'sync_failed', statusReason: 'no_credential' });
      expect((await state(w)).marker).not.toBeNull();
      expect(await harness.get(ProjectsService).show(w.userId, project)).toMatchObject({ id: project });
      expect(await harness.get(IssuesService).show(w.userId, project, issue)).toMatchObject({ id: issue });
    });

    it('E27: a repository that becomes Unavailable discards nothing: the link is not gone, no probe is sent, the marker is kept', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });

      harness.repositories.seed(w.userId, { repositoryId: SYNC_REPOSITORY_ID, ...SYNC_REPOSITORY, status: 'unavailable', integrationSourceIds: [SYNC_INTEGRATION] });
      scriptGet(harness, SYNC_INTEGRATION, notFound());

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'repository_unavailable' });
      expect(calls()).toEqual([]);

      const { link, marker, issue } = await state(w);

      expect(link).toMatchObject({ status: 'linked', statusReason: null });
      expect(marker).not.toBeNull();
      expect(issue.title).toBe('L');
    });

    it('E38: sync is refused only while the repository is Unavailable and resumes when it returns, the project untouched', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });
      const project = () => harness.ds.query('SELECT * FROM issues_projects WHERE id = ?', [w.projectId]);
      const before = await project();

      harness.repositories.seed(w.userId, { repositoryId: SYNC_REPOSITORY_ID, ...SYNC_REPOSITORY, status: 'unavailable', integrationSourceIds: [SYNC_INTEGRATION] });

      expect(await run(w)).toEqual({ kind: 'stopped', reason: 'repository_unavailable' });
      expect(calls()).toEqual([]);

      harness.repositories.seed(w.userId, { repositoryId: SYNC_REPOSITORY_ID, ...SYNC_REPOSITORY, status: 'added', integrationSourceIds: [SYNC_INTEGRATION] });
      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      scriptPut();

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(puts()).toHaveLength(1);
      expect((await state(w)).marker).toBeNull();
      expect(await project()).toEqual(before);
    });
  });
});
