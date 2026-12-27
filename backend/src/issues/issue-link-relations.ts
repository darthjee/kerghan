import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { IssueDependencyRemovalQueue } from './issue-dependency-removal-queue.js';
import { IssueDependencyStore } from './issue-dependency-store.js';
import { IssueMarkers } from './issue-markers.js';
import { IssueParentRemovalQueue } from './issue-parent-removal-queue.js';
import { IssueRepositoryOwners, isCrossOwner } from './issue-repository-owners.js';
import { IssueSubIssueStore } from './issue-sub-issue-store.js';
import { IssueSyncTrigger } from './issue-sync-trigger.js';
import { stampOf } from './timestamps.js';
import { Clock } from '../core/clock.js';
import { LoggerService } from '../core/logger.service.js';

/**
 * What linking and unlinking an issue mean for its relationships with other issues ("blocked by"
 * edges and parent/sub-issue rows): a new link backfills the local ones, an unlink makes them
 * local-only again.
 */
@Injectable()
export class IssueLinkRelations {
  /**
   * @param {IssueDependencyStore} dependencies - The dependency edges.
   * @param {IssueSubIssueStore} subIssues - The parent/sub-issue rows.
   * @param {IssueDependencyRemovalQueue} dependencyRemovals - The queued dependency removals.
   * @param {IssueParentRemovalQueue} parentRemovals - The queued parent removals.
   * @param {IssueRepositoryOwners} owners - Tells a cross-owner pair apart.
   * @param {IssueMarkers} markers - Bumps a sub-issue's marker.
   * @param {IssueSyncTrigger} syncTrigger - The after-commit hook of a bumped marker.
   * @param {DataSource} dataSource - Opens the backfill transactions.
   * @param {Clock} clock - The time source of the marker bumps.
   * @param {LoggerService} logger - Safe-field logs only.
   */
  constructor(
    private readonly dependencies: IssueDependencyStore,
    private readonly subIssues: IssueSubIssueStore,
    private readonly dependencyRemovals: IssueDependencyRemovalQueue,
    private readonly parentRemovals: IssueParentRemovalQueue,
    private readonly owners: IssueRepositoryOwners,
    private readonly markers: IssueMarkers,
    private readonly syncTrigger: IssueSyncTrigger,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Locks the issue's sub-issue rows, before the unlink locks its link (the module's lock order).
   * @param {EntityManager} manager - The unlink transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<void>}
   */
  lock(manager: EntityManager, issueId: number): Promise<void> {
    return this.subIssues.lockForIssue(manager, issueId);
  }

  /**
   * Forgets the push state of every relationship of an issue being unlinked.
   * @param {EntityManager} manager - The unlink transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<void>}
   */
  async reset(manager: EntityManager, issueId: number): Promise<void> {
    await this.dependencies.resetForIssue(manager, issueId);
    await this.subIssues.resetForIssue(manager, issueId);
  }

  /**
   * After the unlink committed: discards the queued removals involving the issue.
   * @param {number} issueId - The issue's internal id.
   * @returns {void}
   */
  forget(issueId: number): void {
    this.dependencyRemovals.discardForIssue(issueId);
    this.parentRemovals.discardForIssue(issueId);
  }

  /**
   * After a link was created: bumps and enqueues a marker for each local relationship whose two
   * sides are now linked. A failure is logged with the issue id only and never fails the request:
   * the rows are the durable record, picked up again by a later trigger.
   * @param {number} userId - The session's user.
   * @param {number} issueId - The newly linked issue's internal id.
   * @returns {Promise<void>}
   */
  async backfill(userId: number, issueId: number): Promise<void> {
    await this.#enqueue('dependency backfill failed', issueId, () => this.dataSource.transaction(
      (manager) => this.dependencies.backfillOnLink(manager, issueId, stampOf(this.clock)),
    ));
    await this.#enqueue('sub-issue backfill failed', issueId, () => this.#backfillSubIssues(userId, issueId));
  }

  /**
   * Bumps the **child's** marker of each waiting relationship, leaving cross-owner pairs out.
   * @param {number} userId - The session's user.
   * @param {number} issueId - The newly linked issue's internal id.
   * @returns {Promise<number[]>} The link ids whose marker was bumped.
   */
  async #backfillSubIssues(userId: number, issueId: number): Promise<number[]> {
    const pairs = await this.subIssues.listAwaitingPush(this.dataSource.manager, issueId);
    const owners = await this.owners.forIssues(userId, pairs.flatMap((pair) => [pair.parentIssueId, pair.childIssueId]));
    const children = pairs
      .filter((pair) => !isCrossOwner(owners.get(pair.parentIssueId), owners.get(pair.childIssueId)))
      .map((pair) => pair.childIssueId)
      .sort((a, b) => a - b);

    if (children.length === 0) return [];

    return this.dataSource.transaction(async (manager) => {
      const linkIds: number[] = [];

      for (const childIssueId of children) {
        const linkId = await this.markers.upsertForEdit(manager, childIssueId, stampOf(this.clock));

        if (linkId !== null) linkIds.push(linkId);
      }

      return linkIds;
    });
  }

  /**
   * @param {string} message - The log message of a failure.
   * @param {number} issueId - The issue's internal id.
   * @param {() => Promise<number[]>} bump - Bumps the markers and answers their link ids.
   * @returns {Promise<void>}
   */
  async #enqueue(message: string, issueId: number, bump: () => Promise<number[]>): Promise<void> {
    try {
      const linkIds = await bump();

      if (linkIds.length > 0) this.syncTrigger.afterCommit(linkIds);
    } catch (error) {
      this.logger.error(message, {
        context: 'IssueLinksService',
        issueId,
        errorClass: error instanceof Error ? error.constructor.name : typeof error,
      });
    }
  }
}
