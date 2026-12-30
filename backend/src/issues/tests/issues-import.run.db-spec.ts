import { IssueGithubLink } from '../entities/issue-github-link.entity.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueImportSkipStore } from '../issue-import-skip-store.js';
import { IssueLabelStore } from '../issue-label-store.js';
import { IssueLinkStore } from '../issue-link-store.js';
import { IssuesService } from '../issues.service.js';
import { ISSUES_IMPORT_JOB } from '../jobs/issues-import.job.js';
import { ISSUES_RECONCILE_JOB } from '../jobs/issues-reconcile.job.js';
import { buildImportWorld, type ImportWorld, INTEGRATION_ID, listed, openPage, runImport, startRun } from './support/import-fixture.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from './support/issues-db-harness.js';
import { seedIssue, seedLink, seedProject } from './support/issues-seeds.js';

// The `issues.import` run (`import.md#execution` and `#import-rules`).
describe('Issues import run (real MySQL)', () => {
  const CAP = 3;
  let harness: IssuesDbHarness;
  let world: ImportWorld;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness({ KERGHAN_ISSUES_MAX_ISSUES_PER_PROJECT: `${CAP}` });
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
  const linkOf = (issueId: number) => harness.ds.getRepository(IssueGithubLink).findOneByOrFail({ issueId });
  const listingCalls = () => harness.github.githubCalls().filter((call) => call.operation === 'listOpenIssues');

  it('imports title, body, state and labels as the base snapshot, with no marker and no GitHub write', async () => {
    const remote = listed({ title: 'Remote', body: 'Body', labels: ['Bug'] });

    script(1, openPage([remote]));

    expect(await run()).toMatchObject({ state: 'done', imported: 1, skipped: 0, capReached: false, failureReason: null });

    const [issue] = await issuesOf();

    expect(issue).toMatchObject({ title: 'Remote', body: 'Body', state: 'open' });
    expect(await harness.get(IssueLabelStore).forIssue(issue.id, harness.ds.manager)).toEqual(['Bug']);
    expect(await linkOf(issue.id)).toMatchObject({
      userId: world.userId, githubIssueId: remote.id, githubNumber: remote.number, status: 'linked', etag: null,
      baseTitle: 'Remote', baseBody: 'Body', baseState: 'open', baseLabels: ['Bug'],
    });
    expect(await harness.ds.query('SELECT w.id FROM issues_pending_writes w JOIN issues_github_links l ON l.id = w.link_id WHERE l.issue_id = ?', [issue.id]))
      .toEqual([]);
    expect(harness.github.githubCalls().map((call) => call.operation)).toEqual(['listOpenIssues']);
  });

  it('skips pull requests, linked and recorded issues, and a second run imports only new ones', async () => {
    const other = await seedProject(harness.ds, world.userId, { name: 'other' });
    const elsewhere = await seedIssue(harness.ds, other.id);
    const [linked, recorded, fresh, pull] = [listed(), listed(), listed(), listed({ isPullRequest: true })];

    await seedLink(harness.ds, { userId: world.userId, issueId: elsewhere.id, githubIssueId: linked.id });
    await harness.get(IssueImportSkipStore).record(harness.ds.manager, world.project.id, recorded.id);
    script(1, openPage([linked, recorded, pull, fresh]));

    expect(await run()).toMatchObject({ state: 'done', imported: 1, skipped: 2 });

    const newer = listed();

    script(1, openPage([linked, recorded, pull, fresh, newer]));

    expect(await run()).toMatchObject({ state: 'done', imported: 1, skipped: 3 });
    expect(await issuesOf()).toHaveLength(2);
  });

  it('walks the pages in order', async () => {
    script(1, openPage([listed()], true));
    script(2, openPage([listed()]));

    expect(await run()).toMatchObject({ state: 'done', imported: 2 });
    expect(listingCalls().map((call) => call.page)).toEqual([1, 2]);
  });

  describe('the cap', () => {
    const titles = async (): Promise<string[]> => (await issuesOf()).map((issue) => issue.title);
    const entries = (count: number) => Array.from({ length: count }, (_entry, index) => listed({ title: `t${index}` }));

    it('keeps the oldest, sets capReached and asks for no further page', async () => {
      script(1, openPage(entries(CAP + 1), true));

      expect(await run()).toMatchObject({ state: 'done', imported: CAP, capReached: true });
      expect(await titles()).toEqual(['t0', 't1', 't2']);
      expect(listingCalls()).toHaveLength(1);
    });

    it('is not reached when exactly the cap is left', async () => {
      script(1, openPage(entries(CAP)));

      expect(await run()).toMatchObject({ state: 'done', imported: CAP, capReached: false });
    });

    it('is reached when the project becomes full while a next page exists', async () => {
      script(1, openPage(entries(CAP), true));

      expect(await run()).toMatchObject({ state: 'done', imported: CAP, capReached: true });
      expect(listingCalls()).toHaveLength(1);
    });

    it('ends a full project done with capReached and no GitHub call', async () => {
      for (let index = 0; index < CAP; index += 1) await seedIssue(harness.ds, world.project.id);

      expect(await run()).toMatchObject({ state: 'done', imported: 0, capReached: true });
      expect(harness.github.githubCalls()).toEqual([]);
    });

    it('is never overshot by creations made during the run (db)', async () => {
      const service = harness.get(IssuesService);

      script(1, openPage(entries(CAP)));
      await startRun(harness, world.project.id);
      harness.workers.enqueue(ISSUES_IMPORT_JOB, { projectId: world.project.id });

      await Promise.allSettled([
        harness.workers.runNext(),
        ...[1, 2, 3].map((turn) => service.create(world.userId, world.project.uuid, { title: `local ${turn}`, body: null })),
      ]);

      expect((await issuesOf()).length).toBe(CAP);
    });
  });

  it('counts a lost duplicate race as a skip and leaves no orphan issue (race)', async () => {
    const other = await seedProject(harness.ds, world.userId, { name: 'other' });
    const elsewhere = await seedIssue(harness.ds, other.id);
    const [taken, fresh] = [listed(), listed()];

    await seedLink(harness.ds, { userId: world.userId, issueId: elsewhere.id, githubIssueId: taken.id });
    jest.spyOn(harness.get(IssueLinkStore), 'linkedAmong').mockResolvedValue(new Set());
    script(1, openPage([taken, fresh]));

    expect(await run()).toMatchObject({ state: 'done', imported: 1, skipped: 1 });
    expect(await issuesOf()).toHaveLength(1);
  });

  describe('reconciles of the new links', () => {
    const reconciled = async (): Promise<number[]> => {
      const rows = await harness.ds.getRepository(IssueGithubLink).find();
      const ids = new Map(rows.map((link) => [link.id, link.githubIssueId]));

      return harness.workers.paramsOf(ISSUES_RECONCILE_JOB).map((params) => ids.get(params.linkId as number) as number);
    };

    it('are enqueued after the run, for hinted links only', async () => {
      const [plain, hinted] = [listed(), listed({ needsReconcile: true })];

      script(1, openPage([plain, hinted]));
      await run();

      expect(await reconciled()).toEqual([hinted.id]);
    });

    it('are enqueued when the run fails too', async () => {
      const hinted = listed({ needsReconcile: true });

      script(1, openPage([hinted], true));
      script(2, { kind: 'not_found' });
      await run();

      expect(await reconciled()).toEqual([hinted.id]);
    });
  });

  it('logs ids, outcome and counts only', async () => {
    script(1, openPage([listed({ title: 'CANARYtitle', body: 'CANARYbody', labels: ['CANARYlabel'] })]));
    await run();

    const { info, warn, error, debug } = harness.logger;
    const logged = JSON.stringify([info, warn, error, debug].map((log) => log.mock.calls).concat(harness.workers.logger.calls));

    expect(logged).not.toContain('CANARY');
    expect(harness.logger.info).toHaveBeenCalledWith('issues import ended', {
      context: 'IssueImportRunner', projectId: world.project.id, outcome: 'done', imported: 1, skipped: 0, ignored: 0,
    });
  });
});
