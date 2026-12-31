import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { IssueDependencyRemovalQueue } from './issue-dependency-removal-queue.js';
import type { DependencyRow, DependencySyncFailure } from './issue-dependency-sync-store.js';
import { IssueDependencySyncStore } from './issue-dependency-sync-store.js';
import { IssueStore } from './issue-store.js';
import { IssuesAccess } from './issues-access.js';
import { stampOf } from './timestamps.js';
import { Clock } from '../core/clock.js';
import { LoggerService } from '../core/logger.service.js';
import type { BlockedByResult, DependencyWriteResult } from '../integrations/integrations-github.public.js';

/**
 * The three GitHub calls of one dependency sync, already bound to the blocked issue's repository,
 * number and integration by the caller (only the issues sync service may inject the writer).
 */
export interface DependencyGithub {
  list(): Promise<BlockedByResult>;
  add(blockingGithubIssueId: number): Promise<DependencyWriteResult>;
  remove(blockingGithubIssueId: number): Promise<DependencyWriteResult>;
}

/** The blocked side of one dependency sync. */
export interface DependencySubject {
  userId: number;
  issueId: number;
  linkId: number;
}

/**
 * What one dependency sync came to: `retry` asks for another attempt of the job, `rate_limited`
 * pauses the integration without consuming one.
 */
export type DependencySyncResult =
  | { kind: 'done' }
  | { kind: 'retry' }
  | { kind: 'rate_limited'; resetAt: Date | null };

/** The `unavailable` reasons worth another attempt of the pull: a refused token mint is not one. */
export const TRANSIENT_REASONS: readonly string[] = ['timeout', 'network_error', 'server_error'];

/** Ends a step early: GitHub answered `rate_limited`, so no further call is made. */
export class RateLimited {
  /**
   * @param {Date | null} resetAt - When the limit resets, or `null`.
   */
  constructor(readonly resetAt: Date | null) {}
}

/**
 * The dependency sync of one blocked issue (`docs/agents/modules/issues/sync.md#dependencies`): the
 * removal drain, the push of pending creates and the pull reconcile. A failure here is scoped to
 * its edge and never changes the link's own status. It never imports the GitHub issue writer: the
 * calls are handed in by the issues sync service.
 */
@Injectable()
export class IssueDependencySync {
  /**
   * @param {IssueDependencySyncStore} store - The push/pull queries.
   * @param {IssueDependencyRemovalQueue} removals - The in-memory, best-effort removal queue.
   * @param {IssueStore} issues - Locks the issues of a pulled edge.
   * @param {DataSource} dataSource - Opens the pull's transaction.
   * @param {Clock} clock - The time source.
   * @param {LoggerService} logger - Safe-field logs only.
   * @param {IssuesAccess} access - Resolves a pulled blocker among the owner's own issues.
   */
  constructor(
    private readonly store: IssueDependencySyncStore,
    private readonly removals: IssueDependencyRemovalQueue,
    private readonly issues: IssueStore,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly logger: LoggerService,
    private readonly access: IssuesAccess,
  ) {}

  /**
   * Pushes the queued removals and the pending creates, then pulls GitHub's blockers. Never
   * throws: an unexpected failure is logged with the link id and error class only.
   * @param {DependencySubject} subject - The blocked issue and its link.
   * @param {DependencyGithub} github - The bound GitHub calls.
   * @param {boolean} lastAttempt - The job's last try: a failed push is then final.
   * @returns {Promise<DependencySyncResult>} Whether anything is still owed.
   */
  async run(subject: DependencySubject, github: DependencyGithub, lastAttempt: boolean): Promise<DependencySyncResult> {
    try {
      const removalsOwed = await this.#pushRemovals(subject.issueId, github, lastAttempt);
      const createsOwed = await this.#pushCreates(subject.issueId, github, lastAttempt);
      const pullOwed = await this.#pull(subject, github, lastAttempt);

      return { kind: removalsOwed || createsOwed || pullOwed ? 'retry' : 'done' };
    } catch (error) {
      if (error instanceof RateLimited) return { kind: 'rate_limited', resetAt: error.resetAt };

      this.logger.error('dependency sync failed', {
        context: 'IssueDependencySync',
        linkId: subject.linkId,
        errorClass: error instanceof Error ? error.constructor.name : typeof error,
      });

      return { kind: 'done' };
    }
  }

  /**
   * Drains the removals queued for a blocked issue. A `404` means already gone. Any other failure
   * stays queued for the next attempt, and is dropped on the last one (there is no row left to
   * carry a failure reason).
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {DependencyGithub} github - The bound GitHub calls.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<boolean>} Whether a removal is still owed.
   */
  async #pushRemovals(blockedIssueId: number, github: DependencyGithub, lastAttempt: boolean): Promise<boolean> {
    let owed = false;

    for (const blockingIssueId of this.removals.pending(blockedIssueId)) {
      const githubId = await this.store.findBlockingGithubId(this.dataSource.manager, blockingIssueId);

      // Discarded meanwhile (the pair was added again, or a side unlinked): send nothing.
      if (!this.removals.has(blockedIssueId, blockingIssueId)) continue;

      const result = githubId === null ? null : await github.remove(githubId);

      if (result?.kind === 'rate_limited') throw new RateLimited(result.resetAt);

      if (result === null || result.kind === 'ok' || result.kind === 'not_found' || lastAttempt) {
        this.removals.discard(blockedIssueId, blockingIssueId);
      } else {
        owed = true;
      }
    }

    return owed;
  }

  /**
   * Pushes every pending "blocked by" create of a blocked issue, one GitHub call each. The
   * candidates are a live query, so it is also the push-time "both sides still linked" re-check.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {DependencyGithub} github - The bound GitHub calls.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<boolean>} Whether a create still needs a further attempt.
   */
  async #pushCreates(blockedIssueId: number, github: DependencyGithub, lastAttempt: boolean): Promise<boolean> {
    let owed = false;

    for (const candidate of await this.store.listPushCandidates(this.dataSource.manager, blockedIssueId)) {
      owed = await this.#pushOne(candidate, github, lastAttempt) || owed;
    }

    return owed;
  }

  /**
   * One push attempt: success sets `synced_at`; a failure is retried within the job's budget, and
   * on the last attempt sets the edge's own `sync_failed_reason`.
   * @param {DependencyRow} candidate - The row to push.
   * @param {DependencyGithub} github - The bound GitHub calls.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<boolean>} Whether this candidate still needs a further attempt.
   */
  async #pushOne(candidate: DependencyRow, github: DependencyGithub, lastAttempt: boolean): Promise<boolean> {
    const result = await github.add(candidate.blockingGithubIssueId);

    if (result.kind === 'rate_limited') throw new RateLimited(result.resetAt);

    if (result.kind === 'ok' || result.kind === 'unprocessable' && await this.#isListed(candidate, github)) {
      await this.store.markSynced(this.dataSource.manager, candidate.id, stampOf(this.clock));
      return false;
    }

    if (!lastAttempt) return true;

    await this.store.markSyncFailed(this.dataSource.manager, candidate.id, failureReason(result));

    return false;
  }

  /**
   * Whether GitHub already has a refused edge (re-added before its removal was sent, or an earlier
   * `POST` that landed unanswered): then it is synced, as a `404` on `DELETE` is a success.
   * @param {DependencyRow} candidate - The refused row.
   * @param {DependencyGithub} github - The bound GitHub calls.
   * @returns {Promise<boolean>} Whether the listing names the blocker.
   */
  async #isListed(candidate: DependencyRow, github: DependencyGithub): Promise<boolean> {
    const result = await github.list();

    if (result.kind === 'rate_limited') throw new RateLimited(result.resetAt);

    return result.kind === 'ok' && result.blockingIds.includes(candidate.blockingGithubIssueId);
  }

  /**
   * Reconciles the blocked issue's rows against GitHub's "blocked by" listing: GitHub wins.
   * @param {DependencySubject} subject - The blocked issue.
   * @param {DependencyGithub} github - The bound GitHub calls.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<boolean>} Whether a transient failure asks for a further attempt.
   */
  async #pull(subject: DependencySubject, github: DependencyGithub, lastAttempt: boolean): Promise<boolean> {
    const result = await github.list();

    if (result.kind === 'rate_limited') throw new RateLimited(result.resetAt);

    if (result.kind !== 'ok') {
      this.logger.debug('dependency pull did not answer ok', { context: 'IssueDependencySync', linkId: subject.linkId, result: result.kind });

      return !lastAttempt && result.kind === 'unavailable' && TRANSIENT_REASONS.includes(result.reason);
    }

    await this.#apply(subject, new Set(result.blockingIds));

    return false;
  }

  /**
   * The pull's transaction: the issues are locked first (the module's lock order), then stale
   * synced rows are deleted and the missing representable ones created.
   * @param {DependencySubject} subject - The blocked issue.
   * @param {Set<number>} remoteIds - The global ids GitHub lists as blockers.
   * @returns {Promise<void>}
   */
  async #apply(subject: DependencySubject, remoteIds: Set<number>): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const blockers = await this.#representable(manager, subject, remoteIds);

      if (await this.issues.lockById(manager, subject.issueId) === null) return;

      const synced = await this.store.listSyncedForPull(manager, subject.issueId);
      const staleIds = synced.filter((row) => !remoteIds.has(row.blockingGithubIssueId)).map((row) => row.id);

      await this.store.deleteByIds(manager, staleIds);

      for (const blockingIssueId of blockers) await this.#createFromRemote(manager, subject.issueId, blockingIssueId);
    });
  }

  /**
   * The Kerghan issues GitHub's blockers resolve to, ascending. An id with no linked issue of this
   * user is not representable and is ignored, and so is one whose removal is still queued.
   * @param {EntityManager} manager - The pull's transaction manager.
   * @param {DependencySubject} subject - The blocked issue.
   * @param {Set<number>} remoteIds - The global ids GitHub lists as blockers.
   * @returns {Promise<number[]>} The blocking issues' internal ids.
   */
  async #representable(manager: EntityManager, subject: DependencySubject, remoteIds: Set<number>): Promise<number[]> {
    const removed = new Set(this.removals.pending(subject.issueId));
    const found: number[] = [];

    for (const githubId of remoteIds) {
      const issueId = await this.access.findOwnIssueIdByGithubId(subject.userId, githubId, manager);

      if (issueId !== null && issueId !== subject.issueId && !removed.has(issueId)) found.push(issueId);
    }

    return found.sort((a, b) => a - b);
  }

  /**
   * @param {EntityManager} manager - The pull's transaction manager.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {number} blockingIssueId - A blocker GitHub currently lists.
   * @returns {Promise<void>}
   */
  async #createFromRemote(manager: EntityManager, blockedIssueId: number, blockingIssueId: number): Promise<void> {
    if (await this.issues.lockById(manager, blockingIssueId) === null) return;

    const now = stampOf(this.clock);

    await this.store.createIfMissing(manager, { blockedIssueId, blockingIssueId, createdAt: now, syncedAt: now });
  }
}

/**
 * The edge's `sync_failed_reason` once the retry budget is used up: what GitHub refused, or
 * `retries_exhausted` for a transient failure.
 * @param {DependencyWriteResult} result - The last failed call's result.
 * @returns {DependencySyncFailure} The reason.
 */
export function failureReason(result: DependencyWriteResult): DependencySyncFailure {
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
