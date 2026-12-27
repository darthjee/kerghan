import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { IssueLinkStore, type SyncFailureReason } from './issue-link-store.js';
import { IssueRateLimitPauses } from './issue-rate-limit-pauses.js';
import { stampOf } from './timestamps.js';
import { Clock } from '../core/clock.js';

/** Why a reconcile stopped without retrying; the job never logs it, specs read it. */
export type StopReason =
  | 'no_link'
  | 'not_approved'
  | 'repository_unavailable'
  | 'credential'
  | 'gone'
  | 'retries_exhausted'
  | 'validation_failed';

/** What one reconcile came to (`docs/agents/modules/issues/sync.md#job`): the job maps it. */
export type ReconcileOutcome =
  | { kind: 'done' }
  | { kind: 'requeue' }
  | { kind: 'stopped'; reason: StopReason }
  | { kind: 'transient' }
  | { kind: 'rate_limited'; until: Date };

/**
 * @param {StopReason} reason - Why the reconcile stopped.
 * @returns {ReconcileOutcome} The `stopped` outcome.
 */
export function stopped(reason: StopReason): ReconcileOutcome {
  return { kind: 'stopped', reason };
}

/**
 * The states a reconcile ends in without committing: a link set `sync_failed`, or parked until a
 * rate limit resets.
 */
@Injectable()
export class IssueSyncStatus {
  /**
   * @param {IssueRateLimitPauses} pauses - The in-memory rate-limit pauses and waiting sets.
   * @param {IssueLinkStore} links - The link status writes.
   * @param {DataSource} dataSource - Opens the status transactions.
   * @param {Clock} clock - The time source.
   */
  constructor(
    private readonly pauses: IssueRateLimitPauses,
    private readonly links: IssueLinkStore,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  /**
   * Sets the link `sync_failed` with a reason.
   * @param {number} linkId - The link.
   * @param {SyncFailureReason} reason - Why.
   * @returns {Promise<ReconcileOutcome>} `stopped`.
   */
  async fail(linkId: number, reason: SyncFailureReason): Promise<ReconcileOutcome> {
    await this.dataSource.transaction((manager) => this.links.markSyncFailed(manager, linkId, reason, stampOf(this.clock)));

    return stopped(reason === 'retries_exhausted' || reason === 'validation_failed' ? reason : 'credential');
  }

  /**
   * Pauses the integration that answered `rate_limited` and parks the link until the reset.
   * @param {number} linkId - The link.
   * @param {number} integrationId - The integration.
   * @param {Date | null} resetAt - When the limit resets, or `null`.
   * @returns {ReconcileOutcome} `rate_limited`.
   */
  pause(linkId: number, integrationId: number, resetAt: Date | null): ReconcileOutcome {
    this.pauses.pause(integrationId, resetAt);

    return this.waitOn(linkId, [integrationId]);
  }

  /**
   * The link joins the waiting set of the paused integration whose reset comes first; no call is made.
   * @param {number} linkId - The link.
   * @param {number[]} integrationIds - The paused candidates.
   * @returns {ReconcileOutcome} `rate_limited` until that reset.
   */
  waitOn(linkId: number, integrationIds: number[]): ReconcileOutcome {
    const earliest = this.pauses.earliestPause(integrationIds);

    if (earliest === null) return { kind: 'rate_limited', until: this.clock.now() };

    return { kind: 'rate_limited', until: this.pauses.wait(earliest.integrationId, linkId) ?? earliest.resetAt };
  }
}
