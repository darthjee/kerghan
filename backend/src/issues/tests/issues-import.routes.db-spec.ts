import { IssueImport } from '../entities/issue-import.entity.js';
import { ISSUES_IMPORT_JOB } from '../jobs/issues-import.job.js';
import { ISSUES_RECONCILE_JOB } from '../jobs/issues-reconcile.job.js';
import { buildIssuesHttpDbHarness, post, type IssuesHttpDbHarness } from './support/issues-http-db-harness.js';
import { seedIssue, seedLink } from './support/issues-seeds.js';
import { buildLinkWorld, linkApi, linkRepository, type LinkWorld } from './support/link-fixture.js';

// import-open.json, import-open/status.json and the project refresh's import (`import.md#routes`).
describe('Issues import routes (real MySQL)', () => {
  const CAP = 3;
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness({
      KERGHAN_ISSUES_MAX_ISSUES_PER_PROJECT: `${CAP}`,
      KERGHAN_ISSUES_LINK_MAX_PER_WINDOW: '4',
    });
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    world = await buildLinkWorld(harness);
    harness.workers.reset();
  });

  const start = (cookie = world.cookie) => post(harness, `/projects/${world.project.uuid}/issues/import-open.json`, cookie, {});
  const status = (cookie = world.cookie) => post(harness, `/projects/${world.project.uuid}/issues/import-open/status.json`, cookie, {});
  const jobs = () => harness.workers.paramsOf(ISSUES_IMPORT_JOB);
  const rows = () => harness.ds.getRepository(IssueImport).findBy({ projectId: world.project.id });
  const fill = async (): Promise<void> => {
    for (let index = 0; index < CAP; index += 1) await seedIssue(harness.ds, world.project.id);
  };
  const endRun = (state: 'done' | 'failed'): Promise<unknown> => harness.ds.getRepository(IssueImport)
    .update({ projectId: world.project.id }, { state, finishedAt: harness.clock.now() });
  const RUNNING = {
    state: 'running', imported: 0, skipped: 0, capReached: false, failureReason: null, retryAt: null, finishedAt: null,
  };

  it('answers 202 with the run and enqueues { projectId } only, then 200 while it runs', async () => {
    const first = await start().expect(202);

    expect(first.body).toEqual({ import: { ...RUNNING, startedAt: harness.clock.now().toISOString() } });

    const second = await start().expect(200);

    expect(second.body).toEqual(first.body);
    expect(jobs()).toEqual([{ projectId: world.project.id }]);
    expect(harness.github.calls).toEqual([]);
  });

  it('starts one run under concurrent calls (db)', async () => {
    const statuses = (await Promise.all([start(), start(), start()])).map((response) => response.status);

    expect(statuses.sort()).toEqual([200, 200, 202]);
    expect(jobs()).toHaveLength(1);
    expect(await rows()).toHaveLength(1);
  });

  it('starts again once a run ended, or its lease ran out', async () => {
    await start().expect(202);
    await endRun('done');
    await start().expect(202);
    harness.clock.advance(5 * 60_000 + 1000);

    expect((await status().expect(200)).body.import).toMatchObject({ state: 'failed', failureReason: 'interrupted', finishedAt: null });

    await start().expect(202);

    expect(jobs()).toHaveLength(3);
    expect(await rows()).toHaveLength(1);
  });

  it('answers { import: null } when never imported, and the same 404 to another user', async () => {
    expect((await status().expect(200)).body).toEqual({ import: null });

    await status(world.intruderCookie).expect(404);
    await start(world.intruderCookie).expect(404);
    expect(jobs()).toEqual([]);
  });

  describe('refusals, with no run and no GitHub call', () => {
    const refused = async (code: string, statusCode = 409): Promise<void> => {
      expect((await start().expect(statusCode)).body.error.code).toBe(code);
      expect(jobs()).toEqual([]);
      expect(await rows()).toEqual([]);
      expect(harness.github.calls).toEqual([]);
    };

    it('a full project', async () => {
      await fill();
      await refused('ISSUES_LIMIT_REACHED');
    });

    it('no repository', async () => {
      await harness.ds.query('UPDATE issues_projects SET repository_id = NULL WHERE id = ?', [world.project.id]);
      await refused('PROJECT_HAS_NO_REPOSITORY');
    });

    it('an Unavailable repository', async () => {
      linkRepository(harness, world.userId, 'unavailable');
      await refused('PROJECT_REPOSITORY_UNAVAILABLE');
    });

    it('the link window, one call counting once', async () => {
      for (const expected of [202, 200, 200, 200]) await start().expect(expected);

      expect((await start().expect(429)).body.error.code).toBe('ISSUE_LINK_RATE_LIMITED');
      await status().expect(200);
    });
  });

  describe('the project refresh', () => {
    const refresh = () => linkApi(harness, world).refreshProject();

    it('reconciles the links, then starts the import', async () => {
      const issue = await seedIssue(harness.ds, world.project.id);
      const link = await seedLink(harness.ds, { userId: world.userId, issueId: issue.id });

      await harness.ds.query('UPDATE issues_github_links SET last_synced_at = NULL WHERE id = ?', [link.id]);

      const response = await refresh().expect(202);

      expect(response.body).toMatchObject({ enqueued: 1, skippedFresh: 0, import: RUNNING });
      expect(harness.workers.enqueued.map((entry) => entry.name)).toEqual([ISSUES_RECONCILE_JOB, ISSUES_IMPORT_JOB]);
    });

    it('lists a project with no links', async () => {
      expect((await refresh().expect(202)).body).toMatchObject({ enqueued: 0, import: RUNNING });
      expect(jobs()).toHaveLength(1);
    });

    it('keeps a run that succeeded under 60 seconds ago, and starts after that', async () => {
      await refresh().expect(202);
      await endRun('done');
      harness.clock.advance(59_000);

      expect((await refresh().expect(202)).body.import).toMatchObject({ state: 'done' });
      expect(jobs()).toHaveLength(1);

      harness.clock.advance(1000);

      expect((await refresh().expect(202)).body.import).toMatchObject({ state: 'running' });
      expect(jobs()).toHaveLength(2);
    });

    it('starts after a failed run at once', async () => {
      await refresh().expect(202);
      await endRun('failed');
      await refresh().expect(202);

      expect(jobs()).toHaveLength(2);
    });

    it('lists no full project', async () => {
      await fill();

      expect((await refresh().expect(202)).body.import).toBeNull();
      expect(jobs()).toEqual([]);
    });

    it('never fails on a start failure', async () => {
      jest.spyOn(harness.workers, 'enqueue').mockImplementationOnce(() => {
        throw new Error('boom');
      });

      expect((await refresh().expect(202)).body.import).toMatchObject({ state: 'running' });

      jest.restoreAllMocks();
    });

  });
});
