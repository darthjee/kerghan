import { IssueLabelStore } from '../issue-label-store.js';
import { IssuesSyncService } from '../issues-sync.service.js';
import { IssuesService } from '../issues.service.js';
import { snapshotIntruder } from './support/intruder-baseline.js';
import { buildIssuesDbHarness, type IssuesDbHarness } from './support/issues-db-harness.js';
import { seedLabels } from './support/issues-seeds.js';
import {
  buildSyncWorld,
  githubCase,
  readState,
  scriptGet,
  SYNC_INTEGRATION,
  SYNC_NUMBER,
  type SyncWorld,
  type SyncWorldOptions,
  uuidsOf,
} from './support/sync-fixture.js';

describe('IssuesSyncService labels (real MySQL)', () => {
  let harness: IssuesDbHarness;
  let service: IssuesSyncService;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
    service = harness.get(IssuesSyncService);
  });

  afterAll(() => harness.close());

  const marker = { revision: 3 };
  const labelsOf = (world: SyncWorld): Promise<string[]> => harness.get(IssueLabelStore).forIssue(world.issueId);
  const reconcile = (world: SyncWorld, lastAttempt = false) => service.reconcile(world.linkId, { lastAttempt });
  const writes = () => harness.github.calls.filter((call) => call.operation === 'addLabels' || call.operation === 'removeLabel');
  const sent = () => writes().map((call) => [call.operation, call.label ?? call.labels]);
  const added = (...labels: string[]) => ({ kind: 'ok' as const, labels });

  /** A world whose `GET` answers these labels. */
  async function world(options: SyncWorldOptions, remote: string[]): Promise<SyncWorld> {
    const built = await buildSyncWorld(harness, options);

    scriptGet(harness, SYNC_INTEGRATION, githubCase({ labels: remote }));

    return built;
  }

  const scriptAdd = (...answers: Parameters<IssuesDbHarness['github']['scriptDependency']>[3][]) => {
    harness.github.scriptDependency(SYNC_INTEGRATION, 'addLabels', SYNC_NUMBER, ...answers);
  };
  const scriptRemove = (...answers: Parameters<IssuesDbHarness['github']['scriptDependency']>[3][]) => {
    harness.github.scriptDependency(SYNC_INTEGRATION, 'removeLabel', SYNC_NUMBER, ...answers);
  };

  it('pulls GitHub\'s labels into an existing link whose base_labels is NULL', async () => {
    const built = await world({}, ['b', 'A']);

    expect(await reconcile(built)).toEqual({ kind: 'done' });

    const { link, issue } = await readState(harness, built);

    expect(await labelsOf(built)).toEqual(['A', 'b']);
    expect([...link.baseLabels ?? []].sort()).toEqual(['A', 'b']);
    expect(link.etag).toBe('W/"g1"');
    expect(issue.updatedAt).toEqual(harness.clock.now());
    expect(writes()).toEqual([]);
  });

  it('writes nothing for the same change on both sides, and the base takes it', async () => {
    const built = await world({ localLabels: ['new'], baseLabels: ['old'], marker }, ['new']);

    await reconcile(built);

    const state = await readState(harness, built);

    expect(writes()).toEqual([]);
    expect(state.link.baseLabels).toEqual(['new']);
    expect(state.marker).toBeNull();
  });

  it('removes first, one call per name with GitHub\'s spelling, then adds in one call, and nulls the etag', async () => {
    const built = await world({ localLabels: ['new'], baseLabels: ['a/b', 'old'], marker }, ['A/B', 'old', 'theirs']);

    scriptRemove({ kind: 'ok' }, { kind: 'not_found' });
    scriptAdd(added('New', 'theirs'));

    expect(await reconcile(built)).toEqual({ kind: 'done' });

    const state = await readState(harness, built);

    expect(sent()).toEqual([['removeLabel', 'A/B'], ['removeLabel', 'old'], ['addLabels', ['new']]]);
    expect(await labelsOf(built)).toEqual(['new', 'theirs']);
    expect([...state.link.baseLabels ?? []].sort()).toEqual(['New', 'theirs']);
    expect(state.link.etag).toBeNull();
    expect(state.marker).toBeNull();
    expect(state.link.status).toBe('linked');
  });

  it('pushes a local removal after a 304, with the base spelling', async () => {
    const built = await buildSyncWorld(harness, { baseLabels: ['Old'], etag: 'W/"g1"', marker });

    scriptGet(harness, SYNC_INTEGRATION, { kind: 'not_modified' });
    scriptRemove({ kind: 'ok' });

    await reconcile(built);

    expect(sent()).toEqual([['removeLabel', 'Old']]);
    expect((await readState(harness, built)).link.baseLabels).toBeNull();
  });

  it('skips pulled labels and requeues when the marker revision moved during the job (race)', async () => {
    const built = await buildSyncWorld(harness, { localLabels: ['mine'], marker });
    const held = harness.github.hold(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER);
    const uuids = await uuidsOf(harness, built);

    scriptAdd(added('mine', 'theirs'));

    const running = reconcile(built);

    await harness.get(IssuesService).edit(built.userId, uuids.project, uuids.issue, { labels: ['mine', 'later'] });
    held.resolve(githubCase({ labels: ['theirs'] }));

    expect(await running).toEqual({ kind: 'requeue' });

    const state = await readState(harness, built);

    expect(await labelsOf(built)).toEqual(['later', 'mine']);
    expect(state.link.baseLabels).toEqual(['mine']);
    expect(state.link.etag).toBeNull();
    expect(state.marker).toMatchObject({ revision: 4 });
  });

  it.each([
    ['a silently dropped label', added('kept'), 'forbidden'],
    ['a 403', { kind: 'forbidden' as const }, 'forbidden'],
    ['a 422', { kind: 'unprocessable' as const }, 'validation_failed'],
  ])('ends sync_failed for %s, keeping the local labels and the marker', async (_label, answer, reason) => {
    const built = await world({ localLabels: ['kept', 'refused'], baseLabels: ['kept'], marker }, ['kept']);

    scriptAdd(answer);

    expect(await reconcile(built)).toMatchObject({ kind: 'stopped' });

    const state = await readState(harness, built);

    expect(state.link).toMatchObject({ status: 'sync_failed', statusReason: reason, baseLabels: ['kept'] });
    expect(state.marker).not.toBeNull();
    expect(await labelsOf(built)).toEqual(['kept', 'refused']);
    expect(writes()).toHaveLength(1);
  });

  it('fails validation_failed for the removal of a pulled ".", with no retry', async () => {
    const built = await world({ baseLabels: ['.'], marker }, ['.']);

    expect(await reconcile(built)).toEqual({ kind: 'stopped', reason: 'validation_failed' });
    expect((await readState(harness, built)).link.statusReason).toBe('validation_failed');
  });

  it('commits only what was pushed on a partial failure, keeps the marker and finishes on the retry', async () => {
    const built = await world({ localLabels: ['new'], baseLabels: ['one', 'two'], marker }, ['one', 'two']);

    scriptRemove({ kind: 'ok' }, { kind: 'unavailable', reason: 'server_error' }, { kind: 'ok' });
    scriptAdd(added('new'));

    expect(await reconcile(built)).toEqual({ kind: 'transient' });

    let state = await readState(harness, built);

    expect(state.link).toMatchObject({ status: 'linked', baseLabels: ['two'], etag: null });
    expect(state.marker).not.toBeNull();
    expect(sent()).toEqual([['removeLabel', 'one'], ['removeLabel', 'two']]);

    scriptGet(harness, SYNC_INTEGRATION, githubCase({ labels: ['two'] }));
    expect(await reconcile(built)).toEqual({ kind: 'done' });

    state = await readState(harness, built);

    expect(state.link.baseLabels).toEqual(['new']);
    expect(state.marker).toBeNull();
  });

  it('commits the PATCHed fields when the label write then fails', async () => {
    const built = await world({ local: { title: 'L' }, localLabels: ['new'], marker: { revision: 1, updatedAt: new Date('2026-06-02T00:00:00Z') } }, []);
    const patched = githubCase({ title: 'L' });

    harness.github.script(SYNC_INTEGRATION, 'updateIssue', SYNC_NUMBER, patched);
    scriptAdd({ kind: 'unprocessable' });

    await reconcile(built);

    const state = await readState(harness, built);

    expect(state.link).toMatchObject({ baseTitle: 'L', statusReason: 'validation_failed' });
    expect(state.marker).not.toBeNull();
  });

  it('falls back to the next candidate when a 403 took nothing, and pauses on a rate limit', async () => {
    const built = await buildSyncWorld(harness, { localLabels: ['new'], marker, integrations: [SYNC_INTEGRATION, 42] });

    scriptGet(harness, SYNC_INTEGRATION, githubCase());
    scriptGet(harness, 42, githubCase());
    scriptAdd({ kind: 'forbidden' });
    harness.github.scriptDependency(42, 'addLabels', SYNC_NUMBER, { kind: 'rate_limited', resetAt: null });
    harness.github.scriptDependency(42, 'getBlockedBy', SYNC_NUMBER, { kind: 'ok', blockingIds: [] });
    harness.github.scriptDependency(42, 'getParentIssue', SYNC_NUMBER, { kind: 'not_found' });

    expect(await reconcile(built)).toMatchObject({ kind: 'rate_limited' });
    expect(writes().map((call) => call.integrationId)).toEqual([SYNC_INTEGRATION, 42]);
    expect((await readState(harness, built)).marker).not.toBeNull();
  });

  it('sends no label for a gone link, and never touches another user\'s labels', async () => {
    const built = await buildSyncWorld(harness, { localLabels: ['mine'], status: 'gone', statusReason: 'deleted' });

    await seedLabels(harness.ds, built.intruder.issueId, 'theirs');

    const before = await snapshotIntruder(harness.ds, built.intruder);

    expect(await reconcile(built)).toEqual({ kind: 'stopped', reason: 'no_link' });
    expect(writes()).toEqual([]);
    expect(await snapshotIntruder(harness.ds, built.intruder)).toEqual(before);
    expect(await harness.get(IssueLabelStore).forIssue(built.intruder.issueId)).toEqual(['theirs']);
  });

  it('logs no label name', async () => {
    const built = await world({ localLabels: ['CANARYlabelLOCAL'], marker }, ['CANARYlabelREMOTE']);

    Object.values(harness.logger).forEach((mock) => mock.mockClear());
    scriptAdd({ kind: 'unprocessable' });
    await reconcile(built);

    expect(JSON.stringify(Object.values(harness.logger).flatMap((mock) => mock.mock.calls))).not.toContain('CANARYlabel');
  });
});
