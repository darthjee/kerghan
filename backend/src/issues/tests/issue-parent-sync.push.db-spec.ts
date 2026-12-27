import { githubCase, SYNC_INTEGRATION, SYNC_NUMBER, SYNC_REPOSITORY, uuidsOf } from './support/sync-fixture.js';
import { IssueGithubLink } from '../entities/issue-github-link.entity.js';
import { IssueSubIssue } from '../entities/issue-sub-issue.entity.js';
import { IssueLinksService } from '../issue-links.service.js';
import { IssueSubIssuesService } from '../issue-sub-issues.service.js';
import { seedIssue, SEED_TIME } from './support/issues-seeds.js';
import { PARENT_NUMBER, PARENT_GITHUB_ID, OTHER_GITHUB_ID, NONE, OK, parentIs, useParentSync } from './support/parent-sync-fixture.js';
// The parent push of the reconcile (`docs/agents/specs/next-workable-issue/sub-issues.md#github-sync`).
describe('IssuesSyncService parent push (real MySQL)', () => {
  const {
    harness, run, calls, state, rowOf, queue, callsOf, script, arrange, relative, projectOn, attach, childGithubId,
  } = useParentSync();

  describe('push', () => {
    it('adds the sub-issue on the parent\'s repository and number, and sets synced_at', async () => {
      const w = await arrange(parentIs(PARENT_GITHUB_ID));
      const parent = await relative(w, PARENT_GITHUB_ID);

      await attach(w, parent);
      script('addSubIssue', PARENT_NUMBER, OK);

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(callsOf('addSubIssue')).toEqual([expect.objectContaining({ number: PARENT_NUMBER, subIssueGithubId: await childGithubId(w) })]);
      expect(await rowOf(w.issueId)).toMatchObject({ parentIssueId: parent.id, syncedAt: harness.clock.now(), syncFailedReason: null });
    });

    it('pushes nothing while the parent is unlinked, and backfills once it is linked', async () => {
      const w = await arrange(NONE);
      const parent = await seedIssue(harness.ds, w.projectId, { title: 'T', body: 'B' });
      const uuids = await uuidsOf(harness, w);
      const [{ uuid }] = await harness.ds.query('SELECT uuid FROM issues WHERE id = ?', [parent.id]) as Array<{ uuid: string }>;

      await attach(w, parent);

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(callsOf('addSubIssue')).toEqual([]);

      harness.github.script(SYNC_INTEGRATION, 'getIssue', PARENT_NUMBER, githubCase({ id: PARENT_GITHUB_ID, number: PARENT_NUMBER }));
      await harness.get(IssueLinksService).attach(w.userId, uuids.project, uuid, { number: PARENT_NUMBER });

      expect((await state(w)).marker).not.toBeNull();
    });

    it('unlinking a side resets the row and discards the queued removals', async () => {
      const w = await arrange();
      const parent = await relative(w, PARENT_GITHUB_ID);
      const uuids = await uuidsOf(harness, w);

      await attach(w, parent, { syncedAt: SEED_TIME, syncFailedReason: 'forbidden' });
      queue().enqueue(w.issueId, parent.id);

      await harness.get(IssueLinksService).unlink(w.userId, uuids.project, uuids.issue, { discardUnsentChanges: true });

      expect(await rowOf(w.issueId)).toMatchObject({ syncedAt: null, syncFailedReason: null });
      expect(queue().pending(w.issueId)).toEqual([]);
    });

    it.each([
      ['another owner', 'octo'],
      ['an Unavailable repository', SYNC_REPOSITORY.owner],
    ])('never pushes nor removes a pair with %s', async (label, owner) => {
      const w = await arrange(NONE);
      const project = await projectOn(w, owner, label === 'another owner' ? 'added' : 'unavailable');
      const parent = await relative(w, PARENT_GITHUB_ID, project.id);

      await attach(w, parent);
      expect(await run(w)).toEqual({ kind: 'done' });
      expect(await rowOf(w.issueId)).toMatchObject({ syncedAt: null, syncFailedReason: null });

      await harness.ds.getRepository(IssueSubIssue).update({ childIssueId: w.issueId }, { syncedAt: SEED_TIME });
      expect(await run(w)).toEqual({ kind: 'done' });

      expect(await rowOf(w.issueId)).not.toBeNull();
      expect(callsOf('addSubIssue')).toEqual([]);
    });

    it('neither pushes nor removes while the parent link is gone', async () => {
      const w = await arrange(NONE);
      const parent = await relative(w, PARENT_GITHUB_ID);

      await harness.ds.getRepository(IssueGithubLink).update({ issueId: parent.id }, { status: 'gone' });
      await attach(w, parent, { syncedAt: SEED_TIME });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(await rowOf(w.issueId)).not.toBeNull();
    });

    it('reports a cross-owner pair as local', async () => {
      const w = await arrange();
      const project = await projectOn(w, 'octo');
      const parent = await relative(w, PARENT_GITHUB_ID, project.id);
      const uuids = await uuidsOf(harness, w);

      await attach(w, parent);

      const [{ uuid }] = await harness.ds.query('SELECT uuid FROM issues WHERE id = ?', [parent.id]) as Array<{ uuid: string }>;
      const { subIssues } = await harness.get(IssueSubIssuesService).list(w.userId, project.uuid, uuid);

      expect(subIssues).toEqual([expect.objectContaining({ id: uuids.issue, syncState: 'local' })]);
    });

    it('a refusal GitHub already satisfies counts as synced', async () => {
      const w = await arrange(parentIs(PARENT_GITHUB_ID));

      await attach(w, await relative(w, PARENT_GITHUB_ID));
      script('addSubIssue', PARENT_NUMBER, { kind: 'unprocessable' });

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(await rowOf(w.issueId)).toMatchObject({ syncedAt: harness.clock.now() });
    });

    it('another GitHub parent ends in validation_failed, leaving the link and GitHub alone', async () => {
      const w = await arrange(parentIs(OTHER_GITHUB_ID));
      const parent = await relative(w, PARENT_GITHUB_ID);

      await relative(w, OTHER_GITHUB_ID, w.projectId, 78);
      await attach(w, parent);
      script('addSubIssue', PARENT_NUMBER, { kind: 'unprocessable' });

      expect(await run(w)).toEqual({ kind: 'transient' });
      expect(await run(w, true)).toEqual({ kind: 'done' });
      expect(await rowOf(w.issueId)).toMatchObject({ parentIssueId: parent.id, syncedAt: null, syncFailedReason: 'validation_failed' });
      expect(callsOf('removeSubIssue')).toEqual([]);
      expect((await state(w)).link.status).toBe('linked');
    });

    it.each([
      [{ kind: 'forbidden' } as const, 'forbidden'],
      [{ kind: 'unavailable', reason: 'server_error' } as const, 'retries_exhausted'],
    ])('a failed push (%o) marks the relationship only, on the last attempt', async (answer, reason) => {
      const w = await arrange(NONE);

      await attach(w, await relative(w, PARENT_GITHUB_ID));
      script('addSubIssue', PARENT_NUMBER, answer);

      expect(await run(w, true)).toEqual({ kind: 'done' });
      expect(await rowOf(w.issueId)).toMatchObject({ syncFailedReason: reason });
      expect((await state(w)).link.status).toBe('linked');
    });

    it('a re-parenting waits while the removal is owed, then removes before adding', async () => {
      const w = await arrange(parentIs(PARENT_GITHUB_ID));
      const former = await relative(w, PARENT_GITHUB_ID);
      const next = await relative(w, OTHER_GITHUB_ID, w.projectId, 78);

      await attach(w, next);
      queue().enqueue(w.issueId, former.id);
      script('removeSubIssue', PARENT_NUMBER, { kind: 'unavailable', reason: 'server_error' }, OK);
      script('addSubIssue', 78, OK);

      expect(await run(w)).toEqual({ kind: 'transient' });
      expect(callsOf('addSubIssue')).toEqual([]);
      expect(await rowOf(w.issueId)).toMatchObject({ parentIssueId: next.id, syncedAt: null });

      script('getParentIssue', SYNC_NUMBER, NONE);
      expect(await run(w)).toEqual({ kind: 'done' });
      expect(calls().map((call) => call.operation).filter((name) => name.endsWith('SubIssue')))
        .toEqual(['removeSubIssue', 'removeSubIssue', 'addSubIssue']);
      expect(queue().pending(w.issueId)).toEqual([]);
    });

    it('a 404 on removal is a success', async () => {
      const w = await arrange(NONE);
      const former = await relative(w, PARENT_GITHUB_ID);

      queue().enqueue(w.issueId, former.id);
      script('removeSubIssue', PARENT_NUMBER, NONE);

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(queue().pending(w.issueId)).toEqual([]);
    });
  });
});
