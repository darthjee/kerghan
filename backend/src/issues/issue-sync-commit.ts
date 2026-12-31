import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { IssueValues } from './github-values.js';
import { applyLabels, emptyDelta, hasChanges, type LabelDelta } from './issue-label-merge.js';
import { IssueLabelStore } from './issue-label-store.js';
import { IssueLinkStore } from './issue-link-store.js';
import { IssueMarkers } from './issue-markers.js';
import { IssueStore } from './issue-store.js';
import type { SyncSubject } from './issue-sync-reader.js';
import { stampOf } from './timestamps.js';
import { Clock } from '../core/clock.js';

/** What a reconcile learned from GitHub and wants to commit. */
export interface CommitPlan {
  /** What the base takes whatever happens: the pushed fields, and the fields both sides agree on (E8). */
  baseValues: Partial<IssueValues>;
  /** GitHub's values for the pulled fields; written to the issue and the base only while the marker revision is unchanged. */
  pulled: Partial<IssueValues>;
  /** The label changes, as `baseValues` and `pulled` are for the fields. */
  labels?: { agreed: LabelDelta; pulled: LabelDelta };
  /** Whether a write was sent (it nulls the stored `ETag`). */
  pushed: boolean;
  /** The `PATCH` response's `updated_at`, else the `GET`'s (the stored one after a `304`). */
  githubUpdatedAt: Date | null;
  /** The `ETag` of the `200` `GET` (the stored one after a `304`): kept only when it stays valid. */
  etag: string | null;
  /** A dependency is still owed to GitHub: the marker stays (`modules/issues/sync.md#dependencies`). */
  keepMarker?: boolean;
  /** A write failed: what was sent is committed, but the link does not leave `sync_failed`. */
  partial?: boolean;
}

/** What the commit does to one link: the plan, and what still holds of it. */
interface CommitWrite {
  subject: SyncSubject;
  plan: CommitPlan;
  /** The locked link's `base_labels`. */
  baseLabels: string[];
  /** Whether the marker revision is still the one the job read. */
  unchanged: boolean;
  clearFailure: boolean;
}

/** How a commit ended: `requeue` when the marker was bumped meanwhile (T6). */
export type CommitResult = 'done' | 'requeue';

/**
 * The reconcile's commit (`docs/agents/modules/issues/sync.md#reconcile`, steps 5 and 6): one
 * transaction in lock order (issue, link, marker) that applies the push effects, the pulled
 * fields only while the marker revision is still the one the job read, and the compare-and-clear.
 * It writes nothing when the issue or the link is gone (E1, E32, E44) and never inserts.
 */
@Injectable()
export class IssueSyncCommit {
  /**
   * @param {DataSource} dataSource - Opens the transaction.
   * @param {IssueStore} issues - Locks and updates the issue.
   * @param {IssueLinkStore} links - Locks the link and writes the sync effects.
   * @param {IssueMarkers} markers - Locks the marker and compare-and-clears it.
   * @param {Clock} clock - The time source of the timestamps.
   * @param {IssueLabelStore} labels - Writes the pulled labels.
   */
  constructor(
    private readonly dataSource: DataSource,
    private readonly issues: IssueStore,
    private readonly links: IssueLinkStore,
    private readonly markers: IssueMarkers,
    private readonly clock: Clock,
    private readonly labels: IssueLabelStore,
  ) {}

  /**
   * Commits one reconcile.
   * @param {SyncSubject} subject - What the job read at the start (revision `R`).
   * @param {CommitPlan} plan - What GitHub answered and the merge decided.
   * @returns {Promise<CommitResult>} `requeue` when an edit bumped the marker meanwhile and it still
   *   exists; `done` otherwise, including when the issue or link no longer exists.
   */
  apply(subject: SyncSubject, plan: CommitPlan): Promise<CommitResult> {
    return this.dataSource.transaction(async (manager) => {
      if (await this.issues.lockById(manager, subject.issueId) === null) return 'done';
      const link = await this.links.lockForCommit(manager, subject.linkId);

      if (link === null) return 'done';

      const read = subject.marker?.revision ?? null;
      const current = await this.#currentRevision(manager, subject.linkId);
      // Unchanged: still the revision the job read (or still no marker). Any edit bumps it.
      const unchanged = current === read;
      const settled = unchanged && await this.#settleMarker(manager, subject.linkId, read, plan.keepMarker === true);

      const clearFailure = settled && plan.partial !== true;

      await this.#write(manager, { subject, plan, baseLabels: link.baseLabels ?? [], unchanged, clearFailure });

      return !unchanged && current !== null ? 'requeue' : 'done';
    });
  }

  /**
   * Locks the marker (the last step of the lock order) and reads its revision.
   * @param {EntityManager} manager - The commit transaction's manager.
   * @param {number} linkId - The link.
   * @returns {Promise<number | null>} The revision, or `null` when there is no marker.
   */
  async #currentRevision(manager: EntityManager, linkId: number): Promise<number | null> {
    return (await this.markers.findRevision(manager, linkId, { lock: true }))?.revision ?? null;
  }

  /**
   * The compare-and-clear of an unchanged marker, skipped when there is nothing to clear or when
   * the plan keeps it.
   * @param {EntityManager} manager - The commit transaction's manager.
   * @param {number} linkId - The link.
   * @param {number | null} revision - The revision the job read, or `null` for none.
   * @param {boolean} keep - Whether the marker stays (a dependency is still owed).
   * @returns {Promise<boolean>} Whether the field push is settled: no marker, cleared, or kept on purpose.
   */
  async #settleMarker(manager: EntityManager, linkId: number, revision: number | null, keep: boolean): Promise<boolean> {
    return revision === null || keep || this.markers.compareAndClear(manager, linkId, revision);
  }

  /**
   * Writes the pulled fields and labels (only while unchanged) and the link's sync effects.
   * @param {EntityManager} manager - The commit transaction's manager.
   * @param {CommitWrite} write - What to commit and what still holds of it.
   * @returns {Promise<void>}
   */
  async #write(manager: EntityManager, write: CommitWrite): Promise<void> {
    const { subject, plan, unchanged, clearFailure } = write;
    const pulled = unchanged ? plan.pulled : {};
    const pulledLabels = (unchanged ? plan.labels?.pulled : undefined) ?? emptyDelta();
    const agreedLabels = plan.labels?.agreed ?? emptyDelta();

    await this.#writeIssue(manager, subject.issueId, pulled, pulledLabels);

    await this.links.recordSync(manager, subject.linkId, {
      base: { ...plan.baseValues, ...pulled },
      ...(hasChanges(agreedLabels) || hasChanges(pulledLabels)
        ? { baseLabels: applyLabels(write.baseLabels, agreedLabels, pulledLabels) }
        : {}),
      githubUpdatedAt: plan.githubUpdatedAt,
      etag: keepsEtag(plan, unchanged) ? plan.etag : null,
      // A failure belongs to an unsent write: only a cleared marker, or no marker at all, leaves it.
      clearFailure,
      now: stampOf(this.clock),
    });
  }

  /**
   * @param {EntityManager} manager - The commit transaction's manager, holding the issue lock.
   * @param {number} issueId - The issue's internal id.
   * @param {Partial<IssueValues>} pulled - The pulled fields.
   * @param {LabelDelta} labels - The pulled labels.
   * @returns {Promise<void>}
   */
  async #writeIssue(manager: EntityManager, issueId: number, pulled: Partial<IssueValues>, labels: LabelDelta): Promise<void> {
    if (Object.keys(pulled).length === 0 && !hasChanges(labels)) return;

    if (hasChanges(labels)) {
      const current = await this.labels.forIssue(issueId, manager);

      await this.labels.replace(manager, issueId, applyLabels(current, labels), stampOf(this.clock));
    }

    await this.issues.update(manager, issueId, pulled, this.clock.now());
  }
}

/**
 * Whether the `GET`'s `ETag` may be stored. A push nulls it (the read after a push is a full
 * `GET`); so does a skipped pull, because the next `GET` must see the pulled change again instead
 * of answering `304`.
 * @param {CommitPlan} plan - What the reconcile wants to commit.
 * @param {boolean} unchanged - Whether the marker revision is still the one the job read.
 * @returns {boolean} `true` when the etag stays valid.
 */
function keepsEtag(plan: CommitPlan, unchanged: boolean): boolean {
  const pulls = Object.keys(plan.pulled).length > 0 || hasChanges(plan.labels?.pulled ?? emptyDelta());

  return !plan.pushed && (unchanged || !pulls);
}
