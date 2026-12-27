import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { IssueSubIssue } from './entities/issue-sub-issue.entity.js';
import { type DependencySubject, type DependencySyncResult, failureReason, RateLimited, TRANSIENT_REASONS } from './issue-dependency-sync.js';
import { IssueParentPairs, type ParentTarget } from './issue-parent-pairs.js';
import { IssueParentPull } from './issue-parent-pull.js';
import { IssueParentRemovalQueue } from './issue-parent-removal-queue.js';
import { IssueSubIssueStore } from './issue-sub-issue-store.js';
import { IssueSubIssueSyncStore } from './issue-sub-issue-sync-store.js';
import { stampOf } from './timestamps.js';
import { Clock } from '../core/clock.js';
import { LoggerService } from '../core/logger.service.js';
import type { ParentIssueResult, SubIssueWriteResult } from '../integrations/integrations-github.public.js';

/**
 * The three GitHub calls of one parent sync, already bound to the sub-issue's integration by the
 * caller (only the issues sync service may inject the writer). `get` reads the sub-issue's parent;
 * the writes address the parent.
 */
export interface ParentGithub {
  get(): Promise<ParentIssueResult>;
  add(parent: ParentTarget, childGithubIssueId: number): Promise<SubIssueWriteResult>;
  remove(parent: ParentTarget, childGithubIssueId: number): Promise<SubIssueWriteResult>;
}

/** The sub-issue side of one parent sync. */
type ParentSubject = DependencySubject;

/**
 * The parent sync of one sub-issue (`docs/agents/specs/next-workable-issue/sub-issues.md#github-sync`):
 * the removal drain, the push of a pending create and the pull. A failure here is scoped to the
 * relationship and never changes the link's own status.
 */
@Injectable()
export class IssueParentSync {
  /**
   * @param {IssueSubIssueStore} store - The relationship of the sub-issue.
   * @param {IssueSubIssueSyncStore} states - The push state writes.
   * @param {IssueParentPairs} pairs - Whether a pair may be written to GitHub.
   * @param {IssueParentPull} pulled - The pull's database half.
   * @param {IssueParentRemovalQueue} removals - The in-memory, best-effort removal queue.
   * @param {DataSource} dataSource - The default connection.
   * @param {Clock} clock - The time source.
   * @param {LoggerService} logger - Safe-field logs only.
   */
  constructor(
    private readonly store: IssueSubIssueStore,
    private readonly states: IssueSubIssueSyncStore,
    private readonly pairs: IssueParentPairs,
    private readonly pulled: IssueParentPull,
    private readonly removals: IssueParentRemovalQueue,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Pushes the queued removals, then the pending create, then pulls GitHub's parent. Never throws:
   * an unexpected failure is logged with the link id and error class only. Call it only after the
   * issue `GET` of the same job succeeded, so that a "no parent" answer can be trusted.
   * @param {ParentSubject} subject - The sub-issue and its link.
   * @param {ParentGithub} github - The bound GitHub calls.
   * @param {boolean} lastAttempt - The job's last try: a failed push is then final.
   * @returns {Promise<DependencySyncResult>} Whether anything is still owed.
   */
  async run(subject: ParentSubject, github: ParentGithub, lastAttempt: boolean): Promise<DependencySyncResult> {
    try {
      // A create waits for the removal: GitHub would refuse a second parent.
      const removalOwed = await this.#pushRemovals(subject, github, lastAttempt);
      const createOwed = !removalOwed && await this.#pushCreate(subject, github, lastAttempt);
      const pullOwed = await this.#pull(subject, github, lastAttempt);

      return { kind: removalOwed || createOwed || pullOwed ? 'retry' : 'done' };
    } catch (error) {
      if (error instanceof RateLimited) return { kind: 'rate_limited', resetAt: error.resetAt };

      this.logger.error('parent sync failed', {
        context: 'IssueParentSync',
        linkId: subject.linkId,
        errorClass: error instanceof Error ? error.constructor.name : typeof error,
      });

      return { kind: 'done' };
    }
  }

  /**
   * Drains the removals queued for the sub-issue. A `404` means already gone; any other failure
   * stays queued until the last attempt. A local-only pair is left queued and not sent, so the pull
   * does not bring it back.
   * @param {ParentSubject} subject - The sub-issue.
   * @param {ParentGithub} github - The bound GitHub calls.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<boolean>} Whether a removal is still owed.
   */
  async #pushRemovals(subject: ParentSubject, github: ParentGithub, lastAttempt: boolean): Promise<boolean> {
    let owed = false;

    for (const parentIssueId of this.removals.pending(subject.issueId)) {
      const pair = await this.pairs.resolve(subject.userId, subject.issueId, parentIssueId);

      // Discarded meanwhile (the pair was set again, or a side unlinked): send nothing.
      if (!this.removals.has(subject.issueId, parentIssueId) || pair.kind === 'local') continue;

      const result = pair.kind === 'syncable' ? await github.remove(pair.parent, pair.childGithubIssueId) : null;

      if (result?.kind === 'rate_limited') throw new RateLimited(result.resetAt);

      if (result === null || result.kind === 'ok' || result.kind === 'not_found' || lastAttempt) {
        this.removals.discard(subject.issueId, parentIssueId);
      } else {
        owed = true;
      }
    }

    return owed;
  }

  /**
   * Pushes the sub-issue's pending relationship, if its pair is syncable.
   * @param {ParentSubject} subject - The sub-issue.
   * @param {ParentGithub} github - The bound GitHub calls.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<boolean>} Whether the create still needs a further attempt.
   */
  async #pushCreate(subject: ParentSubject, github: ParentGithub, lastAttempt: boolean): Promise<boolean> {
    const row = await this.store.findByChild(this.dataSource.manager, subject.issueId);

    if (row === null || row.syncedAt !== null || row.syncFailedReason !== null) return false;

    const pair = await this.pairs.resolve(subject.userId, subject.issueId, row.parentIssueId);

    if (pair.kind !== 'syncable') return false;

    const result = await github.add(pair.parent, pair.childGithubIssueId);

    if (result.kind === 'rate_limited') throw new RateLimited(result.resetAt);

    if (result.kind === 'ok' || result.kind === 'unprocessable' && await this.#hasParent(github, pair.parentGithubIssueId)) {
      await this.states.markSynced(this.dataSource.manager, row.id, stampOf(this.clock));
      return false;
    }

    return this.#failed(row, result, lastAttempt);
  }

  /**
   * @param {IssueSubIssue} row - The refused or failed row.
   * @param {SubIssueWriteResult} result - The last call's result.
   * @param {boolean} lastAttempt - The job's last try, which makes the failure final.
   * @returns {Promise<boolean>} Whether another attempt is due.
   */
  async #failed(row: IssueSubIssue, result: SubIssueWriteResult, lastAttempt: boolean): Promise<boolean> {
    if (!lastAttempt) return true;

    await this.states.markSyncFailed(this.dataSource.manager, row.id, failureReason(result));

    return false;
  }

  /**
   * Whether GitHub already reports the refused parent: then the relationship is synced.
   * @param {ParentGithub} github - The bound GitHub calls.
   * @param {number} parentGithubIssueId - The parent's global id.
   * @returns {Promise<boolean>} Whether it is GitHub's parent.
   */
  async #hasParent(github: ParentGithub, parentGithubIssueId: number): Promise<boolean> {
    const result = await github.get();

    if (result.kind === 'rate_limited') throw new RateLimited(result.resetAt);

    return result.kind === 'ok' && result.parentId === parentGithubIssueId;
  }

  /**
   * Asks GitHub for the parent, on every reconcile, and applies the answer.
   * @param {ParentSubject} subject - The sub-issue.
   * @param {ParentGithub} github - The bound GitHub calls.
   * @param {boolean} lastAttempt - The job's last try.
   * @returns {Promise<boolean>} Whether a transient failure asks for a further attempt.
   */
  async #pull(subject: ParentSubject, github: ParentGithub, lastAttempt: boolean): Promise<boolean> {
    const result = await github.get();

    if (result.kind === 'rate_limited') throw new RateLimited(result.resetAt);

    if (result.kind !== 'ok' && result.kind !== 'not_found') {
      this.logger.debug('parent pull did not answer ok', { context: 'IssueParentSync', linkId: subject.linkId, result: result.kind });

      return !lastAttempt && result.kind === 'unavailable' && TRANSIENT_REASONS.includes(result.reason);
    }

    await this.pulled.apply(subject, result.kind === 'ok' ? result.parentId : null);

    return false;
  }
}
