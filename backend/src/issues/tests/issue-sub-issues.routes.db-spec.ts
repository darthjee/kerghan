import { IssueSubIssue } from '../entities/issue-sub-issue.entity.js';
import { IssueEditRateLimiter } from '../issue-edit-rate-limiter.js';
import { IssueParentRemovalQueue } from '../issue-parent-removal-queue.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness, post } from './support/issues-http-db-harness.js';
import { seedIssue, seedLink, seedProject, seedSubIssue, type SeededIssue, type SeededProject } from './support/issues-seeds.js';
import { buildLinkWorld, type LinkWorld } from './support/link-fixture.js';

// The parent/sub-issue routes (`docs/agents/specs/next-workable-issue/sub-issues.md#api`): the order
// of checks, the relative object with its derived `syncState`, and `parent`/`subIssueCount`.
describe('Issue sub-issue routes (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;
  let parent: SeededIssue;
  let child: SeededIssue;

  const MISSING = '00000000-0000-4000-8000-000000000000';

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness();
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    world = await buildLinkWorld(harness);
    parent = await seedIssue(harness.ds, world.project.id, { title: 'Parent' });
    child = await seedIssue(harness.ds, world.project.id, { title: 'Child' });
  });

  const base = (issue: SeededIssue, project: SeededProject = world.project) => `/projects/${project.uuid}/issues/${issue.uuid}`;
  const set = (issue: SeededIssue, parentIssueId: string) => post(harness, `${base(issue)}/parent/set.json`, world.cookie, { parentIssueId });
  const remove = (issue: SeededIssue) => post(harness, `${base(issue)}/parent/remove.json`, world.cookie);
  const show = async (issue: SeededIssue) => (await post(harness, `${base(issue)}/show.json`, world.cookie).expect(200)).body;
  const rows = () => harness.ds.getRepository(IssueSubIssue).find();
  const link = (issue: SeededIssue, githubIssueId: number) => seedLink(harness.ds, { userId: world.userId, issueId: issue.id, githubIssueId });
  const newIssue = () => seedIssue(harness.ds, world.project.id);

  /** A chain of `length` issues, each the parent of the next. */
  async function chain(length: number): Promise<SeededIssue[]> {
    const issues = [await newIssue()];

    for (let index = 1; index < length; index += 1) {
      issues.push(await newIssue());
      await seedSubIssue(harness.ds, { parentIssueId: issues[index - 1].id, childIssueId: issues[index].id });
    }

    return issues;
  }

  const relative = (issue: SeededIssue, title: string, syncState = 'local') => ({
    id: issue.uuid, title, state: 'open', projectId: world.project.uuid, syncState, syncFailedReason: null,
  });

  it('set answers the child with its parent, counted on the parent and listed', async () => {
    const response = await set(child, parent.uuid).expect(200);

    expect(response.body.issue).toMatchObject({ id: child.uuid, parent: relative(parent, 'Parent'), subIssueCount: 0 });
    expect(await show(parent)).toMatchObject({ parent: null, subIssueCount: 1 });

    const listed = await post(harness, `${base(parent)}/sub-issues.json`, world.cookie).expect(200);

    expect(listed.body).toEqual({ subIssues: [relative(child, 'Child')] });

    const page = await post(harness, `/projects/${world.project.uuid}/issues.json`, world.cookie).expect(200);

    expect(page.body.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: child.uuid, parent: relative(parent, 'Parent'), subIssueCount: 0 }),
      expect.objectContaining({ id: parent.uuid, parent: null, subIssueCount: 1 }),
    ]));
  });

  it('lists the oldest relationship first', async () => {
    const second = await newIssue();

    await set(second, parent.uuid).expect(200);
    await set(child, parent.uuid).expect(200);

    const listed = await post(harness, `${base(parent)}/sub-issues.json`, world.cookie).expect(200);

    expect(listed.body.subIssues.map((entry: { id: string }) => entry.id)).toEqual([second.uuid, child.uuid]);
  });

  it('remove answers the child without a parent, and refuses a second remove', async () => {
    await set(child, parent.uuid).expect(200);

    expect((await remove(child).expect(200)).body.issue).toMatchObject({ parent: null });
    expect(await show(parent)).toMatchObject({ subIssueCount: 0 });
    expect((await remove(child).expect(409)).body.error.code).toBe('ISSUE_PARENT_NOT_SET');
  });

  it('accepts a parent from another project of the same user', async () => {
    const other = await seedProject(harness.ds, world.userId);
    const elsewhere = await seedIssue(harness.ds, other.id, { title: 'Elsewhere' });

    const response = await set(child, elsewhere.uuid).expect(200);

    expect(response.body.issue.parent).toMatchObject({ id: elsewhere.uuid, projectId: other.uuid });
  });

  it('a foreign issue reads exactly like a missing one, on either side, and writes nothing', async () => {
    const intruders = await harness.ds.query('SELECT uuid FROM issues WHERE project_id = ?', [world.intruder.projectId]);

    for (const id of [MISSING, intruders[0].uuid as string]) {
      const response = await set(child, id).expect(404);

      expect(response.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Issue not found' });
      await post(harness, `/projects/${world.project.uuid}/issues/${id}/parent/set.json`, world.cookie, { parentIssueId: parent.uuid }).expect(404);
      await post(harness, `/projects/${world.project.uuid}/issues/${id}/parent/remove.json`, world.cookie).expect(404);
      await post(harness, `/projects/${world.project.uuid}/issues/${id}/sub-issues.json`, world.cookie).expect(404);
    }

    expect(await rows()).toEqual([]);
  });

  it('refuses in the documented order: self, already set, cycle', async () => {
    await set(child, parent.uuid).expect(200);

    expect((await set(child, child.uuid).expect(422)).body.error.code).toBe('ISSUE_SELF_PARENT');
    expect((await set(child, parent.uuid).expect(409)).body.error.code).toBe('ISSUE_PARENT_ALREADY_SET');
    expect((await set(parent, child.uuid).expect(422)).body.error.code).toBe('ISSUE_PARENT_CYCLE');
  });

  it('refuses an indirect cycle', async () => {
    const [top, , bottom] = await chain(3);

    expect((await set(top, bottom.uuid).expect(422)).body.error.code).toBe('ISSUE_PARENT_CYCLE');
  });

  it('refuses a ninth ancestor, counting the attached subtree', async () => {
    const above = await chain(8);
    const [top] = await chain(2);
    const leaf = await newIssue();

    expect((await set(top, above[7].uuid).expect(409)).body.error.code).toBe('ISSUE_PARENT_DEPTH_EXCEEDED');
    await set(leaf, above[7].uuid).expect(200);
    expect((await set(await newIssue(), leaf.uuid).expect(409)).body.error.code).toBe('ISSUE_PARENT_DEPTH_EXCEEDED');
  });

  it('refuses the 101st sub-issue', async () => {
    for (let index = 0; index < 100; index += 1) {
      await seedSubIssue(harness.ds, { parentIssueId: parent.id, childIssueId: (await newIssue()).id });
    }

    expect((await set(child, parent.uuid).expect(409)).body.error.code).toBe('ISSUE_SUB_ISSUES_LIMIT_REACHED');
  });

  it('never creates a cycle from two concurrent sets', async () => {
    for (let run = 0; run < 3; run += 1) {
      const [first, second] = [await newIssue(), await newIssue()];
      const answers = await Promise.all([set(first, second.uuid), set(second, first.uuid)]);

      expect(answers.map((answer) => answer.status).sort()).toEqual([200, 422]);
    }
  });

  it('gives one parent to two concurrent sets of the same child', async () => {
    const other = await newIssue();
    const answers = await Promise.all([set(child, parent.uuid), set(child, other.uuid)]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    expect(await rows()).toHaveLength(1);
  });

  it('bumps the child marker, queues the removal only when both sides are linked, and set discards it', async () => {
    const queue = harness.get(IssueParentRemovalQueue);

    await link(child, 9_001);
    await set(child, parent.uuid).expect(200);
    expect((await show(child)).link.states).toContain('pending');
    await remove(child).expect(200);
    expect(queue.pending(child.id)).toEqual([]);

    await link(parent, 9_002);
    await set(child, parent.uuid).expect(200);
    expect((await show(child)).parent).toMatchObject({ syncState: 'pending' });
    await remove(child).expect(200);
    expect(queue.pending(child.id)).toEqual([parent.id]);
    await set(child, parent.uuid).expect(200);
    expect(queue.pending(child.id)).toEqual([]);
  });

  it('shares the edit rate limit', async () => {
    const limiter = harness.get(IssueEditRateLimiter);
    const consume = jest.spyOn(limiter, 'consume');

    await set(child, parent.uuid).expect(200);
    await remove(child).expect(200);

    expect(consume.mock.calls).toEqual([[world.userId, 1], [world.userId, 1]]);
    consume.mockRestore();
  });

  it('reports parent and subIssueCount after the other side is deleted', async () => {
    await set(child, parent.uuid).expect(200);
    await post(harness, `${base(parent)}/delete.json`, world.cookie).expect(200);

    expect(await show(child)).toMatchObject({ parent: null });
  });
});
