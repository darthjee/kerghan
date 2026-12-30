import { IssuesSyncService } from '../issues-sync.service.js';
import { claimedIssueIds, seedClaim } from './support/claim-seeds.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from './support/issues-db-harness.js';
import { buildSyncWorld, githubCase, readState, scriptGet, SYNC_INTEGRATION } from './support/sync-fixture.js';

describe('Issue claims and the sync pull (real MySQL)', () => {
  let harness: IssuesDbHarness;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
  });

  afterAll(() => harness.close());

  async function reconcileWith(attributes: Parameters<typeof githubCase>[0]) {
    const world = await buildSyncWorld(harness);

    scriptGet(harness, SYNC_INTEGRATION, githubCase(attributes));
    await seedClaim(harness.ds, world.issueId, new Date(harness.clock.now().getTime() + 60_000));
    await harness.get(IssuesSyncService).reconcile(world.linkId, { lastAttempt: false });

    return world;
  }

  it('deletes the claim when the pull closes the issue', async () => {
    const world = await reconcileWith({ state: 'closed' });

    expect((await readState(harness, world)).issue.state).toBe('closed');
    expect(await claimedIssueIds(harness.ds)).toEqual([]);
  });

  it('keeps the claim when the pull changes labels and title only', async () => {
    const world = await reconcileWith({ title: 'Renamed', labels: ['phase'] });

    expect(await claimedIssueIds(harness.ds)).toEqual([world.issueId]);
  });
});
