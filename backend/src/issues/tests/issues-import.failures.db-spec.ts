import { Issue } from '../entities/issue.entity.js';
import { IssueImportSkipStore } from '../issue-import-skip-store.js';
import { ISSUES_IMPORT_JOB } from '../jobs/issues-import.job.js';
import { ProjectsService } from '../projects.service.js';
import {
  buildImportWorld,
  githubCalled,
  type ImportWorld,
  INTEGRATION_ID,
  listed,
  openPage,
  runImport,
  startRun,
  stateOf,
} from './support/import-fixture.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from './support/issues-db-harness.js';

// The guards, failures and mid-run changes of the `issues.import` run (`import.md#execution`).
describe('Issues import run failures (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let world: ImportWorld;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    world = await buildImportWorld(harness);
  });

  afterEach(() => jest.restoreAllMocks());

  const script = (page: number, answer: Parameters<typeof harness.github.script>[3], integrationId = INTEGRATION_ID) =>
    harness.github.script(integrationId, 'listOpenIssues', page, answer);
  const run = () => runImport(harness, world.project.id);
  const issuesOf = () => harness.ds.getRepository(Issue).find({ where: { projectId: world.project.id }, order: { id: 'ASC' } });
  const listingCalls = () => harness.github.githubCalls().filter((call) => call.operation === 'listOpenIssues');

  describe('guards, before any GitHub call', () => {
    const failed = (failureReason: string) => ({ state: 'failed', failureReason, imported: 0 });

    it('ends an unapproved owner interrupted', async () => {
      await harness.ds.query('UPDATE auth_users SET status = ? WHERE id = ?', ['pending', world.userId]);

      expect(await run()).toMatchObject(failed('interrupted'));
      expect(harness.github.githubCalls()).toEqual([]);
    });

    it.each(['unavailable', 'gone'])('ends a repository that is %s repository_unavailable', async (state) => {
      harness.repositories.reset();
      if (state === 'unavailable') {
        harness.repositories.seed(world.userId, { repositoryId: 7001, githubId: 700, status: 'unavailable' });
      }

      expect(await run()).toMatchObject(failed('repository_unavailable'));
      expect(harness.github.githubCalls()).toEqual([]);
    });

    it('ends without a candidate credential_unusable', async () => {
      harness.github.setUsable(world.userId, []);

      expect(await run()).toMatchObject(failed('credential_unusable'));
      expect(harness.github.githubCalls()).toEqual([]);
    });

    it('is a silent no-op for a deleted project', async () => {
      await startRun(harness, world.project.id);
      await harness.ds.query('UPDATE issues_projects SET deleted_at = ?, deleted_token = id WHERE id = ?', [new Date(), world.project.id]);
      harness.workers.enqueue(ISSUES_IMPORT_JOB, { projectId: world.project.id });
      await harness.workers.runNext();

      expect(await stateOf(harness, world.project.id)).toMatchObject({ state: 'running', finishedAt: null });
      expect(harness.github.githubCalls()).toEqual([]);
    });
  });

  describe('listing failures', () => {
    it.each([
      [{ kind: 'not_found' }, 'repository_unavailable'],
      [{ kind: 'gone' }, 'repository_unavailable'],
      [{ kind: 'moved' }, 'repository_unavailable'],
      [{ kind: 'unavailable', reason: 'redirect' }, 'github_unavailable'],
      [{ kind: 'unavailable', reason: 'unexpected' }, 'github_unavailable'],
      [{ kind: 'unavailable', reason: 'timeout' }, 'github_unavailable'],
    ] as const)('maps %o to %s', async (answer, failureReason) => {
      script(1, answer);

      expect(await run()).toMatchObject({ state: 'failed', failureReason });
      expect(listingCalls()).toHaveLength(1);
    });

    it.each(['invalid_credentials', 'forbidden', 'integration_unusable'] as const)(
      'falls back on %s, and ends credential_unusable when no candidate is left',
      async (kind) => {
        const answer = kind === 'integration_unusable' ? { kind, reason: 'status' as const } : { kind };

        script(1, answer);
        script(1, answer, 42);

        expect(await run()).toMatchObject({ state: 'failed', failureReason: 'credential_unusable' });
        expect(listingCalls().map((call) => call.integrationId)).toEqual([41, 42]);
      },
    );

    it('continues with the next candidate', async () => {
      script(1, { kind: 'invalid_credentials' });
      script(1, openPage([listed()]), 42);

      expect(await run()).toMatchObject({ state: 'done', imported: 1 });
    });

    it('pauses a rate-limited integration, keeps what was written and stores the reset', async () => {
      const resetAt = new Date(harness.clock.now().getTime() + 600_000);

      script(1, openPage([listed()], true));
      script(2, { kind: 'rate_limited', resetAt });

      expect(await run()).toMatchObject({ state: 'failed', failureReason: 'rate_limited', retryAt: resetAt, imported: 1 });

      harness.github.calls.length = 0;
      script(1, openPage([]), 42);

      expect(await run()).toMatchObject({ state: 'done' });
      expect(listingCalls().map((call) => call.integrationId)).toEqual([42]);
    });

    it('ends an internal error interrupted', async () => {
      jest.spyOn(harness.github, 'listOpenIssues').mockRejectedValueOnce(new Error('boom'));

      expect(await run()).toMatchObject({ state: 'failed', failureReason: 'interrupted' });
    });
  });

  describe('changes during a run', () => {
    /** Starts a run and parks it on its second page. */
    async function parked() {
      script(1, openPage([listed()], true));
      const held = harness.github.hold(INTEGRATION_ID, 'listOpenIssues', 2);

      await startRun(harness, world.project.id);
      harness.workers.enqueue(ISSUES_IMPORT_JOB, { projectId: world.project.id });
      const running = harness.workers.runNext();

      await githubCalled(harness, 2);

      return { held, running };
    }

    it('ends repository_changed when the project\'s repository changed', async () => {
      const { held, running } = await parked();

      await harness.ds.query('UPDATE issues_projects SET repository_id = 9 WHERE id = ?', [world.project.id]);
      held.resolve(openPage([listed()]));
      await running;

      expect(await stateOf(harness, world.project.id)).toMatchObject({ state: 'failed', failureReason: 'repository_changed', imported: 1 });
      expect(await issuesOf()).toHaveLength(1);
    });

    it('stops a superseded job without writing', async () => {
      const { held, running } = await parked();

      harness.clock.advance(6 * 60_000);
      await startRun(harness, world.project.id);
      held.resolve(openPage([listed()]));
      await running;

      expect(await stateOf(harness, world.project.id)).toMatchObject({ state: 'running', imported: 0, claimedAt: null });
      expect(await issuesOf()).toHaveLength(1);
    });

    it('does nothing for a second job of a claimed run', async () => {
      const { held, running } = await parked();

      harness.workers.enqueue(ISSUES_IMPORT_JOB, { projectId: world.project.id });
      await harness.workers.runNext();

      expect(listingCalls()).toHaveLength(2);

      held.resolve(openPage([]));
      await running;
    });

    it('respects an unlink recorded while it runs', async () => {
      const { held, running } = await parked();
      const unlinked = listed();

      await harness.get(IssueImportSkipStore).record(harness.ds.manager, world.project.id, unlinked.id);
      held.resolve(openPage([unlinked]));
      await running;

      expect(await stateOf(harness, world.project.id)).toMatchObject({ state: 'done', imported: 1, skipped: 1 });
    });

    it('stops silently when the project is deleted', async () => {
      const { held, running } = await parked();

      await harness.get(ProjectsService).delete(world.userId, world.project.uuid);
      held.resolve(openPage([listed()]));
      await running;

      expect(await harness.ds.query('SELECT id FROM issues WHERE project_id = ?', [world.project.id])).toEqual([]);
      expect(await harness.ds.query('SELECT id FROM issues_imports')).toEqual([]);
    });
  });
});
