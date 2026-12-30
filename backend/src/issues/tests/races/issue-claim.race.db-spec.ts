import { Issue } from '../../entities/issue.entity.js';
import { IssueClaimStore } from '../../issue-claim-store.js';
import { IssueNextService } from '../../issue-next.service.js';
import { IssuesService } from '../../issues.service.js';
import type { NextIssueInput, NextIssueResponse } from '../../types/issues-api.types.js';
import { claimedIssueIds } from '../support/claim-seeds.js';
import { buildIssuesHttpDbHarness, type IssuesHttpDbHarness } from '../support/issues-http-db-harness.js';
import { seedIssue, type SeededIssue } from '../support/issues-seeds.js';
import { buildLinkWorld, type LinkWorld } from '../support/link-fixture.js';
import { lockWaiterOn, until } from '../support/race-helpers.js';

const INPUT: NextIssueInput = {
  repository: 'darthjee/kerghan', labels: [], excludeLabels: [], epic: null, priorityLabels: [], claim: { leaseSeconds: 60 },
};

// Claiming against concurrent writers (`docs/agents/specs/next-workable-issue/next-issue.md#claims`):
// the project lock serializes claimers, and the candidate is checked again under its own lock.
describe('Issue claim races (real MySQL)', () => {
  let harness: IssuesHttpDbHarness;
  let world: LinkWorld;
  let first: SeededIssue;
  let second: SeededIssue;

  beforeAll(async () => {
    harness = await buildIssuesHttpDbHarness({ KERGHAN_ISSUES_NEXT_MAX_PER_WINDOW: '1000' });
  });

  afterAll(() => harness.close());

  beforeEach(async () => {
    jest.restoreAllMocks();
    world = await buildLinkWorld(harness);
    first = await seedIssue(harness.ds, world.project.id);
    second = await seedIssue(harness.ds, world.project.id);
  });

  const next = () => harness.get(IssueNextService).next(world.userId, INPUT);
  const issues = () => harness.get(IssuesService);

  it.each([1, 2, 3, 4, 5])('never hands the same issue to concurrent requests (run %i)', async () => {
    const answers = await Promise.all([next(), next(), next()]);
    const ids = answers.map((answer) => answer.issue?.id ?? null);

    expect(ids.filter((id) => id !== null).sort()).toEqual([first.uuid, second.uuid].sort());
    expect(ids.filter((id) => id === null)).toHaveLength(1);
  });

  /** Closes `first` in an open transaction, then runs a claim that has to wait for it. */
  async function claimWhileClosing(): Promise<NextIssueResponse> {
    let pending: Promise<NextIssueResponse> | undefined;

    await harness.ds.transaction(async (manager) => {
      await manager.query("UPDATE issues SET state = 'closed' WHERE id = ?", [first.id]);
      pending = next();
      await until(() => lockWaiterOn(harness.ds, 'issues'), 'the claim to wait on the issue lock');
    });

    return pending!;
  }

  it('passes over a candidate closed while it waited for the lock', async () => {
    expect((await claimWhileClosing()).issue?.id).toBe(second.uuid);
    expect(await claimedIssueIds(harness.ds)).toEqual([second.id]);
  });

  it.each([
    ['an edit', () => issues().edit(world.userId, world.project.uuid, first.uuid, { state: 'closed' })],
    ['a bulk close', () => issues().bulkState(world.userId, world.project.uuid, { issueIds: [first.uuid], state: 'closed' })],
  ])('leaves no claim on an issue closed by %s that waited for the claim', async (_name, close) => {
    const store = harness.get(IssueClaimStore);
    const original = store.replace.bind(store);
    let closing: Promise<unknown> = Promise.resolve();

    jest.spyOn(store, 'replace').mockImplementationOnce(async (manager, claim) => {
      closing = close();
      await until(() => lockWaiterOn(harness.ds, 'issues'), 'the close to wait on a lock');

      return original(manager, claim);
    });

    expect((await next()).issue?.id).toBe(first.uuid);
    await closing;

    expect((await harness.ds.getRepository(Issue).findOneByOrFail({ id: first.id })).state).toBe('closed');
    expect(await claimedIssueIds(harness.ds)).toEqual([]);
  });
});
