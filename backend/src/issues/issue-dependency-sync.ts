import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { IssueDependencyRemovalQueue } from './issue-dependency-removal-queue.js';
import type { DependencyRow, DependencySyncFailure } from './issue-dependency-sync-store.js';
import { IssueDependencySyncStore } from './issue-dependency-sync-store.js';
import { stampOf } from './timestamps.js';
import { Clock } from '../core/clock.js';
import { LoggerService } from '../core/logger.service.js';
import type { BlockedByResult, DependencyWriteResult } from '../integrations/integrations-github.public.js';

/** One dependency push's result, for the caller to classify. */
export type PushCallResult = DependencyWriteResult;

/**
 * The DB-only half of the dependency sync (`docs/agents/specs/issue-dependencies/sync.md`): the
 * push-create diff, the best-effort removal drain and the pull reconcile. It never imports the
 * GitHub issue writer itself (only the issues sync service may, `integrations-writer-boundary.spec.ts`);
 * the actual GitHub calls are made by the caller and handed in as typed results or as
 * `getBlockedBy`/`removeBlockedBy`-shaped callbacks.
 */
@Injectable()
export class IssueDependencySync {
  /**
   * @param {IssueDependencySyncStore} store - The push/pull queries.
   * @param {IssueDependencyRemovalQueue} removals - The in-memory, best-effort removal queue.
   * @param {DataSource} dataSource - Opens the pull's transaction.
   * @param {Clock} clock - The time source.
   * @param {LoggerService} logger - Safe-field logs only.
   */
  constructor(
    private readonly store: IssueDependencySyncStore,
    private readonly removals: IssueDependencyRemovalQueue,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Pushes every pending "blocked by" create of a blocked issue, one GitHub call each.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {(blockingGithubIssueId: number) => Promise<PushCallResult>} call - Makes the actual
   *   `addBlockedBy` call (owned by the caller, the issues sync service).
   * @param {boolean} lastAttempt - The job's last try: a transient failure exhausts instead of
   *   waiting for a further attempt.
   * @returns {Promise<boolean>} Whether a transient failure still needs a further attempt (the
   *   caller folds this into the overall reconcile outcome, without ever touching the link's own
   *   status).
   */
  async pushCreates(blockedIssueId: number, call: (blockingGithubIssueId: number) => Promise<PushCallResult>, lastAttempt: boolean): Promise<boolean> {
    const candidates = await this.store.listPushCandidates(this.dataSource.manager, blockedIssueId);
    let needsRetry = false;

    for (const candidate of candidates) {
      needsRetry = await this.#pushOne(candidate, call, lastAttempt) || needsRetry;
    }

    return needsRetry;
  }

  /**
   * Drains and attempts every removal queued for a blocked issue; best-effort, so any outcome
   * (success, not-found, or any failure) is final: there is no row left to retry from.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {(blockingGithubIssueId: number) => Promise<PushCallResult>} call - Makes the actual
   *   `removeBlockedBy` call.
   * @returns {Promise<void>}
   */
  async pushRemovals(blockedIssueId: number, call: (blockingGithubIssueId: number) => Promise<PushCallResult>): Promise<void> {
    for (const blockingIssueId of this.removals.drain(blockedIssueId)) {
      const githubId = await this.store.findBlockingGithubId(this.dataSource.manager, blockingIssueId);

      if (githubId !== null) await call(githubId);
    }
  }

  /**
   * Reconciles a blocked issue's dependency rows against GitHub's current "blocked by" listing.
   * @param {number} userId - The project owner, scoping the GitHub-id lookup.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {() => Promise<BlockedByResult>} call - Makes the actual `getBlockedBy` call.
   * @returns {Promise<void>}
   */
  async pull(userId: number, blockedIssueId: number, call: () => Promise<BlockedByResult>): Promise<void> {
    const result = await call();

    if (result.kind !== 'ok') {
      this.logger.debug('dependency pull did not answer ok', { context: 'IssueDependencySync', blockedIssueId, result: result.kind });
      return;
    }

    const remoteIds = new Set(result.blockingIds);

    await this.dataSource.transaction(async (manager) => {
      const synced = await this.store.listSyncedForPull(manager, blockedIssueId);
      const staleIds = synced.filter((row) => !remoteIds.has(row.blockingGithubIssueId)).map((row) => row.id);

      await this.store.deleteByIds(manager, staleIds);

      for (const githubId of remoteIds) {
        await this.#createFromRemote(manager, userId, blockedIssueId, githubId);
      }
    });
  }

  /**
   * One push attempt: success sets `synced_at`; a non-transient failure sets the edge's own
   * `sync_failed_reason`; a transient one exhausts on `lastAttempt`, else is left pending for a
   * further attempt.
   * @param {DependencyRow} candidate - The row to push.
   * @param {(blockingGithubIssueId: number) => Promise<PushCallResult>} call - Makes the call.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<boolean>} Whether this candidate still needs a further attempt.
   */
  async #pushOne(candidate: DependencyRow, call: (blockingGithubIssueId: number) => Promise<PushCallResult>, lastAttempt: boolean): Promise<boolean> {
    const result = await call(candidate.blockingGithubIssueId);

    if (result.kind === 'ok') {
      await this.store.markSynced(this.dataSource.manager, candidate.id, stampOf(this.clock));
      return false;
    }

    const reason = classifyPushFailure(result);

    if (reason !== 'retries_exhausted') {
      await this.store.markSyncFailed(this.dataSource.manager, candidate.id, reason);
      return false;
    }

    if (lastAttempt) {
      await this.store.markSyncFailed(this.dataSource.manager, candidate.id, reason);
      return false;
    }

    return true;
  }

  /**
   * @param {EntityManager} manager - The pull's transaction manager.
   * @param {number} userId - The project owner.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {number} githubId - A global GitHub issue id GitHub currently lists as a blocker.
   * @returns {Promise<void>}
   */
  async #createFromRemote(manager: EntityManager, userId: number, blockedIssueId: number, githubId: number): Promise<void> {
    const blockingIssueId = await this.store.resolveLinkedIssue(manager, userId, githubId);

    if (blockingIssueId === null) return;

    const now = stampOf(this.clock);

    await this.store.createIfMissing(manager, { blockedIssueId, blockingIssueId, createdAt: now, syncedAt: now });
  }
}

/**
 * Maps a push's failure to the edge's vocabulary. `rate_limited`/`invalid_credentials`/
 * `integration_unusable`/`unavailable` are transient (retried within the budget);
 * `forbidden`/`unprocessable` are immediate; `not_found` (the blocking issue no longer exists on
 * GitHub) is treated like a validation failure.
 * @param {PushCallResult} result - The failed call's result.
 * @returns {DependencySyncFailure} The edge's `sync_failed_reason`, or `'retries_exhausted'` to
 *   mean "transient, within budget".
 */
function classifyPushFailure(result: PushCallResult): DependencySyncFailure {
  switch (result.kind) {
    case 'forbidden':
      return 'forbidden';
    case 'unprocessable':
    case 'not_found':
      return 'validation_failed';
    default:
      return 'retries_exhausted';
  }
}
