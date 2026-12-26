import { seedUser } from '../../repositories/tests/support/two-user-baseline.js';
import { Issue } from '../entities/issue.entity.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness, post } from './support/issues-http-db-harness.js';
import { seedIssue, seedProject, type IssueSeed, type SeededProject } from './support/issues-seeds.js';

// `POST /issues/search.json`: the caller's issues across every live project, by title.
describe('Issue search route (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let userId: number;
  let cookie: string;
  let alpha: SeededProject;
  let beta: SeededProject;

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    userId = await seedUser(harness.ds, 'searcher');
    cookie = harness.sessionFor(userId);
    alpha = await seedProject(harness.ds, userId, { name: 'Alpha' });
    beta = await seedProject(harness.ds, userId, { name: 'Beta' });
  });

  const search = async (body: Record<string, unknown> = {}, session = cookie) =>
    (await post(harness, '/issues/search.json', session, body).expect(200)).body;
  const titles = async (body: Record<string, unknown> = {}): Promise<string[]> =>
    (await search(body)).issues.map((issue: { title: string }) => issue.title);

  /** Seeds an issue created on the given day of June 2026. */
  async function issueOn(project: SeededProject, day: number, seed: IssueSeed): Promise<string> {
    const issue = await seedIssue(harness.ds, project.id, seed);

    await harness.ds.getRepository(Issue).update({ id: issue.id }, { createdAt: new Date(Date.UTC(2026, 5, day)) });

    return issue.uuid;
  }

  it('matches across projects, open and closed, with exactly the documented members', async () => {
    const first = await issueOn(alpha, 1, { title: 'Fix the BUG', body: 'secret body' });
    const second = await issueOn(beta, 2, { title: 'bug report', state: 'closed' });

    await issueOn(beta, 3, { title: 'unrelated', body: 'bug' });

    expect(await search({ search: 'Bug' })).toEqual({
      issues: [
        { id: second, title: 'bug report', state: 'closed', projectId: beta.uuid, projectName: 'Beta' },
        { id: first, title: 'Fix the BUG', state: 'open', projectId: alpha.uuid, projectName: 'Alpha' },
      ],
      pagination: { page: 1, perPage: 50, total: 2, totalPages: 1 },
    });
  });

  it('never returns another user\'s issues or a deleted project\'s', async () => {
    const gone = await seedProject(harness.ds, userId, { deleted: true });

    await issueOn(gone, 1, { title: 'issue of a deleted project' });
    await issueOn(alpha, 2, { title: 'my issue' });

    expect(await titles()).toEqual(['my issue']);
    expect(await titles({ search: 'issue' })).toEqual(['my issue']);
    expect(await titles({ search: 'intruder' })).toEqual([]);
  });

  it('orders newest first, then by the latest insert, and paginates with the totals', async () => {
    await issueOn(beta, 2, { title: 'newer' });
    await issueOn(alpha, 1, { title: 'older, inserted first' });
    await issueOn(beta, 1, { title: 'older, inserted last' });

    expect(await titles()).toEqual(['newer', 'older, inserted last', 'older, inserted first']);

    const page = await search({ page: 2, perPage: 2 });

    expect(page.issues.map((issue: { title: string }) => issue.title)).toEqual(['older, inserted first']);
    expect(page.pagination).toEqual({ page: 2, perPage: 2, total: 3, totalPages: 2 });
  });

  it.each([
    ['%', '100% done', '100 done'],
    ['_', 'snake_case', 'snakeXcase'],
    ['\\', 'a\\b', 'ab'],
  ])('takes %s literally', async (wildcard, matching, other) => {
    await issueOn(alpha, 1, { title: matching });
    await issueOn(alpha, 2, { title: other });

    expect(await titles({ search: wildcard })).toEqual([matching]);
  });

  it('answers an empty list for no match, a page past the end and a user with no projects', async () => {
    await issueOn(alpha, 1, { title: 'only one' });

    expect(await search({ search: 'nothing' })).toEqual({ issues: [], pagination: { page: 1, perPage: 50, total: 0, totalPages: 0 } });
    expect(await search({ page: 2 })).toEqual({ issues: [], pagination: { page: 2, perPage: 50, total: 1, totalPages: 1 } });

    const lonely = harness.sessionFor(await seedUser(harness.ds, 'lonely'));

    expect(await search({}, lonely)).toEqual({ issues: [], pagination: { page: 1, perPage: 50, total: 0, totalPages: 0 } });
  });
});
