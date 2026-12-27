import { USER_DELETED, UserDeletedEvent } from '../../auth/events/user-deleted.event.js';
import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';
import { IssueImportSkipStore } from '../issue-import-skip-store.js';
import { IssuesEventsListener } from '../issues-events.listener.js';
import { ProjectsService } from '../projects.service.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness } from './support/issues-http-db-harness.js';
import { seedProject } from './support/issues-seeds.js';
import { buildLinkWorld, linkApi, type LinkWorld, rowCount, scriptIssue } from './support/link-fixture.js';

// The skip record of an unlinked issue (`import.md#unlinked-issues`) and the import cascades.
describe('Import skip records (real MySQL)', () => {
  const GITHUB_ID = 2 ** 31 + 12;
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    world = await buildLinkWorld(harness);
    scriptIssue(harness, { id: GITHUB_ID, number: 12, title: 'Remote', body: 'body' });
  });

  const api = () => linkApi(harness, world);
  const skips = async (): Promise<Array<{ project_id: number; github_issue_id: string | number }>> =>
    harness.ds.query('SELECT project_id, github_issue_id FROM issues_import_skips');
  const importAndUnlink = async (): Promise<string> => {
    const uuid = (await api().importIssue().expect(201)).body.id as string;

    await api().unlink(uuid).expect(200);

    return uuid;
  };
  const seedState = (projectId: number): Promise<unknown> => harness.ds.query(
    'INSERT INTO issues_imports (project_id, state, started_at, heartbeat_at) VALUES (?, ?, ?, ?)',
    [projectId, 'done', new Date('2026-06-01T12:00:00Z'), new Date('2026-06-01T12:00:00Z')],
  );

  it('unlink records the GitHub issue for the project', async () => {
    await importAndUnlink();

    const rows = await skips();

    expect(rows).toHaveLength(1);
    expect(rows[0].project_id).toBe(world.project.id);
    expect(Number(rows[0].github_issue_id)).toBe(GITHUB_ID);
  });

  it('recording the same issue twice keeps one record', async () => {
    const store = harness.get(IssueImportSkipStore);

    await store.record(harness.ds.manager, world.project.id, GITHUB_ID);
    await store.record(harness.ds.manager, world.project.id, GITHUB_ID);

    expect(await skips()).toHaveLength(1);
    expect(await store.recordedAmong(harness.ds.manager, world.project.id, [GITHUB_ID, 1])).toEqual(new Set([GITHUB_ID]));
  });

  it('a single import removes the record, and an attach does too', async () => {
    const uuid = await importAndUnlink();

    await api().attach(uuid).expect(200);
    expect(await skips()).toEqual([]);

    await api().unlink(uuid).expect(200);
    await api().importIssue().expect(201);
    expect(await skips()).toEqual([]);
  });

  it('deleting the kept Kerghan issue keeps the record', async () => {
    const uuid = await importAndUnlink();

    await harness.ds.query('DELETE FROM issues WHERE uuid = ?', [uuid]);

    expect(await skips()).toHaveLength(1);
  });

  it('project deletion removes the state and the records of that project only', async () => {
    const other = await seedProject(harness.ds, world.userId, { name: 'other' });

    await importAndUnlink();
    await harness.ds.query('INSERT INTO issues_import_skips (project_id, github_issue_id) VALUES (?, ?)', [other.id, 1]);
    await seedState(world.project.id);
    await seedState(other.id);

    await harness.get(ProjectsService).delete(world.userId, world.project.uuid);

    expect((await skips()).map((row) => row.project_id)).toEqual([other.id]);
    expect(await harness.ds.query('SELECT project_id FROM issues_imports')).toEqual([{ project_id: other.id }]);
  });

  it(`${USER_DELETED} removes the user's states and records only`, async () => {
    const stranger = await seedUser(harness.ds, 'stranger');
    const foreign = await seedProject(harness.ds, stranger);

    await importAndUnlink();
    await seedState(world.project.id);
    await seedState(foreign.id);
    await harness.ds.query('INSERT INTO issues_import_skips (project_id, github_issue_id) VALUES (?, ?)', [foreign.id, 1]);

    await harness.get(IssuesEventsListener).onUserDeleted(new UserDeletedEvent(world.userId));

    expect((await skips()).map((row) => row.project_id)).toEqual([foreign.id]);
    expect(await harness.ds.query('SELECT project_id FROM issues_imports')).toEqual([{ project_id: foreign.id }]);
    expect(await rowCount(harness, 'issues_projects')).toBe(1);
  });
});
