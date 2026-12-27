import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { IssueParentPairs } from './issue-parent-pairs.js';
import { IssueParentRemovalQueue } from './issue-parent-removal-queue.js';
import { IssueStore } from './issue-store.js';
import { IssueSubIssueStore } from './issue-sub-issue-store.js';
import { IssuesAccess } from './issues-access.js';
import { stampOf } from './timestamps.js';
import { Clock } from '../core/clock.js';

/** The sub-issue whose parent is being pulled. */
export interface PulledChild {
  userId: number;
  issueId: number;
}

/**
 * The pull of one sub-issue's parent (`docs/agents/specs/next-workable-issue/sub-issues.md#pull`):
 * a row pending, failed or local-only always wins; a synced row follows GitHub while its pair is
 * syncable. It runs under the owner's project locks, checks cycles and ignores the limits.
 */
@Injectable()
export class IssueParentPull {
  /**
   * @param {IssueSubIssueStore} store - The relationship reads and writes.
   * @param {IssueParentPairs} pairs - Whether a synced row may be removed.
   * @param {IssueParentRemovalQueue} removals - A queued pair is never recreated.
   * @param {IssueStore} issues - Locks the issue rows.
   * @param {IssuesAccess} access - Resolves GitHub's parent among the owner's issues, and the locks.
   * @param {DataSource} dataSource - Opens the pull's transaction.
   * @param {Clock} clock - The time source.
   */
  constructor(
    private readonly store: IssueSubIssueStore,
    private readonly pairs: IssueParentPairs,
    private readonly removals: IssueParentRemovalQueue,
    private readonly issues: IssueStore,
    private readonly access: IssuesAccess,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  /**
   * Reconciles the local row against GitHub's answer.
   * @param {PulledChild} child - The sub-issue.
   * @param {number | null} parentGithubId - The global id of GitHub's parent, or `null` for none.
   * @returns {Promise<void>}
   */
  async apply(child: PulledChild, parentGithubId: number | null): Promise<void> {
    const row = await this.store.findByChild(this.dataSource.manager, child.issueId);

    // A local row that is not synced wins, and nothing to pull needs no lock.
    if (row === null ? parentGithubId === null : row.syncedAt === null) return;

    const removable = row !== null
      && (await this.pairs.resolve(child.userId, child.issueId, row.parentIssueId)).kind === 'syncable';

    await this.dataSource.transaction('READ COMMITTED', async (manager) => {
      await this.access.lockLiveProjects(child.userId, manager);

      const parentIssueId = await this.#mapped(manager, child, parentGithubId);

      await this.#lockIssues(manager, child.issueId, parentIssueId);
      await this.#replace(manager, child.issueId, parentIssueId, removable ? row.parentIssueId : null);
    });
  }

  /**
   * @param {EntityManager} manager - The pull's manager.
   * @param {PulledChild} child - The sub-issue.
   * @param {number | null} parentGithubId - GitHub's parent.
   * @returns {Promise<number | null>} The owner's linked issue it maps to, or `null`.
   */
  async #mapped(manager: EntityManager, child: PulledChild, parentGithubId: number | null): Promise<number | null> {
    if (parentGithubId === null) return null;

    const issueId = await this.access.findOwnIssueIdByGithubId(child.userId, parentGithubId, manager);

    return issueId === child.issueId ? null : issueId;
  }

  /**
   * @param {EntityManager} manager - The pull's manager.
   * @param {number} childIssueId - The sub-issue.
   * @param {number | null} parentIssueId - The mapped parent, if any.
   * @returns {Promise<void>}
   */
  async #lockIssues(manager: EntityManager, childIssueId: number, parentIssueId: number | null): Promise<void> {
    const ids = parentIssueId === null ? [childIssueId] : [childIssueId, parentIssueId].sort((a, b) => a - b);

    for (const issueId of ids) await this.issues.lockById(manager, issueId);
  }

  /**
   * Deletes a synced row GitHub no longer has (only the one found removable), then creates GitHub's.
   * @param {EntityManager} manager - The pull's manager.
   * @param {number} childIssueId - The sub-issue.
   * @param {number | null} parentIssueId - GitHub's parent among the owner's issues, if any.
   * @param {number | null} removableParentId - The parent of the synced row the pull may remove.
   * @returns {Promise<void>}
   */
  async #replace(manager: EntityManager, childIssueId: number, parentIssueId: number | null, removableParentId: number | null): Promise<void> {
    const row = await this.store.findByChild(manager, childIssueId, { lock: true });

    if (row !== null) {
      const stale = row.syncedAt !== null && row.parentIssueId === removableParentId && row.parentIssueId !== parentIssueId;

      if (!stale) return;

      await this.store.deleteByChild(manager, childIssueId);
    }

    if (parentIssueId !== null) await this.#create(manager, childIssueId, parentIssueId);
  }

  /**
   * @param {EntityManager} manager - The pull's manager.
   * @param {number} childIssueId - The sub-issue.
   * @param {number} parentIssueId - GitHub's parent.
   * @returns {Promise<void>}
   */
  async #create(manager: EntityManager, childIssueId: number, parentIssueId: number): Promise<void> {
    if (this.removals.has(childIssueId, parentIssueId)) return;
    if ((await this.store.ancestorIds(manager, parentIssueId)).includes(childIssueId)) return;

    const now = stampOf(this.clock);

    await this.store.insert(manager, { parentIssueId, childIssueId, createdAt: now, syncedAt: now });
  }
}
