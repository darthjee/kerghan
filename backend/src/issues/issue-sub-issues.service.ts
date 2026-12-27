import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { duplicateEntryIndex, SUB_ISSUE_CHILD_INDEX } from './duplicate-entry.js';
import type { Issue } from './entities/issue.entity.js';
import { IssueEditRateLimiter } from './issue-edit-rate-limiter.js';
import { issueEditRateLimited, issueNotFound } from './issue-http-errors.js';
import { IssueMarkers } from './issue-markers.js';
import { IssueParentRemovalQueue } from './issue-parent-removal-queue.js';
import { IssueParentRules } from './issue-parent-rules.js';
import { IssuePresenter } from './issue-presenter.js';
import { IssueRepositoryOwners, isCrossOwner } from './issue-repository-owners.js';
import { IssueStore } from './issue-store.js';
import { issueParentAlreadySet, issueParentNotSet, issueSelfParent } from './issue-sub-issue-http-errors.js';
import { IssueSubIssuePresenter } from './issue-sub-issue-presenter.js';
import { IssueSubIssueStore } from './issue-sub-issue-store.js';
import { IssueSyncTrigger } from './issue-sync-trigger.js';
import { IssuesAccess } from './issues-access.js';
import { stampOf } from './timestamps.js';
import type { ParentSetInput, ParentWriteResponse, SubIssuesResponse } from './types/issues-api.types.js';
import { Clock } from '../core/clock.js';
import { LoggerService } from '../core/logger.service.js';

/** What a write settled: the child, and the link whose marker was bumped. */
interface Written {
  child: Issue;
  linkId: number | null;
}

/** A removal's outcome, with the parent that was removed. */
interface Removed extends Written {
  parentIssueId: number;
}

/**
 * The parent/sub-issue routes (`docs/agents/specs/next-workable-issue/sub-issues.md#api`):
 * `:issueId` is the sub-issue of `set`/`remove` and the parent of the list. Both writes run under
 * the caller's live project locks, so two concurrent requests cannot make a cycle or pass a limit,
 * share the `ISSUE_EDIT_RATE_LIMITED` bucket (weight 1) and bump the **child's** pending marker.
 */
@Injectable()
export class IssueSubIssuesService {
  /**
   * @param {IssuesAccess} access - The single "this user's live project/issue, or 404" check.
   * @param {IssueSubIssueStore} store - The `issues_sub_issues` reads and writes.
   * @param {IssueSubIssuePresenter} relatives - Builds the list entries.
   * @param {IssuePresenter} presenter - Builds the child's issue object.
   * @param {IssueEditRateLimiter} limiter - The shared per-user edit window.
   * @param {IssueMarkers} markers - Bumps the child's pending-write marker.
   * @param {IssueSyncTrigger} syncTrigger - The after-commit hook of a bumped marker.
   * @param {IssueParentRemovalQueue} removals - The in-memory, best-effort removal queue.
   * @param {IssueRepositoryOwners} owners - Tells a cross-owner pair apart.
   * @param {DataSource} dataSource - Opens the write transactions.
   * @param {Clock} clock - The time source.
   * @param {LoggerService} logger - Safe-field logs only.
   * @param {IssueStore} issues - Locks the issue rows before a write.
   * @param {IssueParentRules} rules - The checks on a new relationship.
   */
  constructor(
    private readonly access: IssuesAccess,
    private readonly store: IssueSubIssueStore,
    private readonly relatives: IssueSubIssuePresenter,
    private readonly presenter: IssuePresenter,
    private readonly limiter: IssueEditRateLimiter,
    private readonly markers: IssueMarkers,
    private readonly syncTrigger: IssueSyncTrigger,
    private readonly removals: IssueParentRemovalQueue,
    private readonly owners: IssueRepositoryOwners,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly logger: LoggerService,
    private readonly issues: IssueStore,
    private readonly rules: IssueParentRules,
  ) {}

  /**
   * The direct sub-issues of `:issueId`.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The parent's public id.
   * @returns {Promise<SubIssuesResponse>} `{ subIssues }`, oldest relationship first.
   * @throws {NotFoundException} `NOT_FOUND` for a missing project, or an issue that is missing or in another project.
   */
  async list(userId: number, projectUuid: string, issueUuid: string): Promise<SubIssuesResponse> {
    const issue = await this.#findIssue(userId, projectUuid, issueUuid);

    return { subIssues: await this.relatives.subIssues(issue.id) };
  }

  /**
   * Gives `:issueId` a parent, checking in the documented order: the rate limit, both issues, the
   * self reference, an existing parent, a cycle, the depth and the count.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The sub-issue's public id.
   * @param {ParentSetInput} input - The parent's public uuid.
   * @returns {Promise<ParentWriteResponse>} `{ issue }`, the sub-issue refreshed.
   * @throws {HttpException} The failures of `sub-issues.md#errors`.
   */
  async set(userId: number, projectUuid: string, issueUuid: string, input: ParentSetInput): Promise<ParentWriteResponse> {
    this.#consumeRateLimit(userId);

    const { child, linkId, parentIssueId } = await this.dataSource.transaction(
      'READ COMMITTED',
      (manager) => this.#setIn(manager, userId, projectUuid, issueUuid, input),
    );

    // A removal still queued for this pair would delete the relationship just added.
    this.removals.discard(child.id, parentIssueId);
    this.#afterCommit(linkId);

    return { issue: await this.presenter.present(child) };
  }

  /**
   * Removes the parent of `:issueId`; a removal still owed to GitHub is queued when both sides are
   * linked and share an owner.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The sub-issue's public id.
   * @returns {Promise<ParentWriteResponse>} `{ issue }`, the sub-issue refreshed.
   * @throws {NotFoundException} `NOT_FOUND` for a missing project or issue.
   * @throws {ConflictException} `ISSUE_PARENT_NOT_SET` when it has no parent.
   */
  async remove(userId: number, projectUuid: string, issueUuid: string): Promise<ParentWriteResponse> {
    this.#consumeRateLimit(userId);

    const removed = await this.dataSource.transaction(
      'READ COMMITTED',
      (manager) => this.#removeIn(manager, userId, projectUuid, issueUuid),
    );

    await this.#queueRemoval(userId, removed);
    this.#afterCommit(removed.linkId);

    return { issue: await this.presenter.present(removed.child) };
  }

  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The sub-issue's public id.
   * @param {ParentSetInput} input - The parent's public uuid.
   * @returns {Promise<Written & { parentIssueId: number }>} The write's outcome.
   */
  async #setIn(
    manager: EntityManager,
    userId: number,
    projectUuid: string,
    issueUuid: string,
    input: ParentSetInput,
  ): Promise<Written & { parentIssueId: number }> {
    await this.access.lockLiveProjects(userId, manager);

    const child = await this.#findIssue(userId, projectUuid, issueUuid, manager);
    const parent = await this.access.findOwnIssue(userId, input.parentIssueId, manager);

    if (parent.id === child.id) throw issueSelfParent();

    await this.#lockIssues(manager, child.id, parent.id);
    await this.rules.assertAttachable(manager, child.id, parent.id);
    await this.#insert(manager, child.id, parent.id);

    const linkId = await this.markers.upsertForEdit(manager, child.id, stampOf(this.clock));

    return { child, linkId, parentIssueId: parent.id };
  }

  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} childIssueId - The sub-issue.
   * @param {number} parentIssueId - The new parent.
   * @returns {Promise<void>}
   */
  async #insert(manager: EntityManager, childIssueId: number, parentIssueId: number): Promise<void> {
    try {
      await this.store.insert(manager, { parentIssueId, childIssueId, createdAt: stampOf(this.clock) });
    } catch (error) {
      if (duplicateEntryIndex(error) === SUB_ISSUE_CHILD_INDEX) throw issueParentAlreadySet();

      throw error;
    }
  }

  /**
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The sub-issue's public id.
   * @returns {Promise<Removed>} The write's outcome.
   */
  async #removeIn(manager: EntityManager, userId: number, projectUuid: string, issueUuid: string): Promise<Removed> {
    await this.access.lockLiveProjects(userId, manager);

    const child = await this.#findIssue(userId, projectUuid, issueUuid, manager);
    const row = await this.store.findByChild(manager, child.id);

    if (row === null) throw issueParentNotSet();

    await this.#lockIssues(manager, child.id, row.parentIssueId);
    await this.store.deleteByChild(manager, child.id);

    const linkId = await this.markers.upsertForEdit(manager, child.id, stampOf(this.clock));

    return { child, linkId, parentIssueId: row.parentIssueId };
  }

  /**
   * Queues the `DELETE` owed to GitHub. A pair that is local-only (a side unlinked, or different
   * repository owners) is never removed there.
   * @param {number} userId - The session's user.
   * @param {Removed} removed - What was removed.
   * @returns {Promise<void>}
   */
  async #queueRemoval(userId: number, { child, linkId, parentIssueId }: Removed): Promise<void> {
    if (linkId === null || !(await this.markers.hasLink(this.dataSource.manager, parentIssueId))) return;

    const owners = await this.owners.forIssues(userId, [child.id, parentIssueId]);

    if (!isCrossOwner(owners.get(child.id), owners.get(parentIssueId))) this.removals.enqueue(child.id, parentIssueId);
  }

  /**
   * The rate limit shared with issue edits (weight 1); a refused call consumes nothing.
   * @param {number} userId - The session's user.
   * @returns {void}
   * @throws {HttpException} `ISSUE_EDIT_RATE_LIMITED` (429) when the user's window is full.
   */
  #consumeRateLimit(userId: number): void {
    const decision = this.limiter.consume(userId, 1);

    if (!decision.allowed) throw issueEditRateLimited(Math.ceil(decision.retryAfterMs / 1000));
  }

  /**
   * @param {number} userId - The session's user.
   * @param {string} projectUuid - The project's public id.
   * @param {string} issueUuid - The issue's public id.
   * @param {EntityManager} [manager] - The transaction's manager.
   * @returns {Promise<Issue>} The issue, resolved the same way every other issue route does.
   */
  async #findIssue(userId: number, projectUuid: string, issueUuid: string, manager?: EntityManager): Promise<Issue> {
    const project = await this.access.findLiveProject(userId, projectUuid, manager);

    return this.access.findIssueInProject(project, issueUuid, manager);
  }

  /**
   * Locks both issue rows, by ascending id (the module's lock order).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {...number} issueIds - The internal ids.
   * @returns {Promise<void>}
   * @throws {NotFoundException} `NOT_FOUND` when one of them is gone.
   */
  async #lockIssues(manager: EntityManager, ...issueIds: number[]): Promise<void> {
    for (const issueId of [...issueIds].sort((a, b) => a - b)) {
      if (await this.issues.lockById(manager, issueId) === null) throw issueNotFound();
    }
  }

  /**
   * Runs the sync trigger for a bumped marker. A failure is logged with the link id only (never
   * content) and never fails the request.
   * @param {number | null} linkId - The link whose marker was bumped, or `null` when none was.
   * @returns {void}
   */
  #afterCommit(linkId: number | null): void {
    if (linkId === null) return;

    try {
      this.syncTrigger.afterCommit([linkId]);
    } catch (error) {
      this.logger.error('sub-issue sync trigger failed', {
        context: 'IssueSubIssuesService',
        linkIds: [linkId],
        errorClass: error instanceof Error ? error.constructor.name : typeof error,
      });
    }
  }
}
