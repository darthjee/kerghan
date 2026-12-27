import { buildIssuesDbHarness, type IssuesDbHarness } from './issues-db-harness.js';
import { buildSyncWorld, readState, SYNC_INTEGRATION, SYNC_NUMBER, type SyncState, type SyncWorld, type SyncWorldOptions } from './sync-fixture.js';
import type { FakeCall } from '../../../integrations/tests/support/fake-integrations-github.service.js';
import { githubIssue, issue as issueCase } from '../../../integrations/tests/support/github-builders.js';
import { IssuesSyncService, type ReconcileOutcome } from '../../issues-sync.service.js';

/** GitHub's `updated_at` of the fixture issue as `buildSyncWorld` seeds it (one hour before `TM`). */
export const EARLIER = new Date('2026-06-01T11:00:00Z');
/** The marker's `Tm` the newest-edit-wins cases compare against. */
export const TM = new Date('2026-06-01T12:00:00Z');
/** A GitHub `updated_at` newer than `TM`. */
export const LATER = new Date('2026-06-01T13:00:00Z');
/** The `updated_at` GitHub answers a scripted PATCH with (`scriptPut`). */
export const PUT_AT = new Date('2026-06-01T14:00:00Z');

/** The reconcile harness and its helpers; `harness` and `service` are live views, valid once `beforeAll` has run. */
export interface ReconcileHarness {
  /** The Issues providers on real MySQL with a scripted GitHub (a live view, safe to destructure). */
  readonly harness: IssuesDbHarness;
  /** The service under test (a live view, safe to destructure). */
  readonly service: IssuesSyncService;
  /** Seeds a fresh sync world (`buildSyncWorld`). */
  world(options?: SyncWorldOptions): Promise<SyncWorld>;
  /** Reconciles the world's link. */
  run(w: SyncWorld, lastAttempt?: boolean): Promise<ReconcileOutcome>;
  /** Reads the world's issue, link and marker back (`readState`). */
  state(w: SyncWorld): Promise<SyncState>;
  /** Every GitHub call the scripted service captured since the last `world()`. */
  calls(): FakeCall[];
  /**
   * The field-sync calls only: `getBlockedBy` and `getParentIssue` excluded, since those pulls
   * (`docs/agents/specs/issue-dependencies/sync.md#pull-github-local-edge`) runs on every
   * reconcile independently of the field walk these specs exercise.
   */
  fieldCalls(): FakeCall[];
  /** The captured `updateIssue` calls. */
  puts(): FakeCall[];
  /** Scripts the fixture issue's PATCH on `SYNC_INTEGRATION` to succeed, answering `updatedAt`. */
  scriptPut(updatedAt?: Date): void;
}

/**
 * Registers the `IssuesDbHarness` lifecycle of a reconcile spec (`beforeAll` builds it and looks up
 * `IssuesSyncService`, `afterAll` closes it) and returns the helpers every reconcile spec shares.
 * Call it once at the top of the spec's `describe`; every member reads the harness lazily, so the
 * result can be destructured before `beforeAll` runs.
 * @returns The harness views and helpers.
 */
export function useReconcileHarness(): ReconcileHarness {
  let harness: IssuesDbHarness;
  let service: IssuesSyncService;

  beforeAll(async () => {
    harness = await buildIssuesDbHarness();
    service = harness.get(IssuesSyncService);
  });

  afterAll(() => harness.close());

  const calls = (): FakeCall[] => harness.github.githubCalls();

  return {
    harness: liveView(() => harness),
    service: liveView(() => service),
    world: (options: SyncWorldOptions = {}) => buildSyncWorld(harness, options),
    run: (w, lastAttempt = false) => service.reconcile(w.linkId, { lastAttempt }),
    state: (w) => readState(harness, w),
    calls,
    fieldCalls: () => calls().filter((call) => !['getBlockedBy', 'getParentIssue'].includes(call.operation)),
    puts: () => calls().filter((call) => call.operation === 'updateIssue'),
    scriptPut: (updatedAt = PUT_AT) => harness.github.script(
      SYNC_INTEGRATION, 'updateIssue', SYNC_NUMBER, issueCase(githubIssue({ number: SYNC_NUMBER, updatedAt })),
    ),
  };
}

/**
 * A view that forwards every property read to the object `read` returns at that moment, binding
 * methods to it (so private members still work).
 * @param read - Returns the current object.
 * @returns The view.
 */
function liveView<T extends object>(read: () => T): T {
  return new Proxy({} as T, {
    get: (_target, property) => {
      const current = read();
      const value: unknown = Reflect.get(current, property, current);

      return typeof value === 'function' ? value.bind(current) : value;
    },
  });
}
