import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';
import { IssueDependency } from './entities/issue-dependency.entity.js';
import { IssueMarkers } from './issue-markers.js';

// Named SQL constants only (docs/agents/modules/issues/security.md#review-checklist, item 7):
// a template literal that reads as SQL may interpolate nothing but one of these.
const PROJECT_ISSUE_IDS = 'SELECT id FROM issues WHERE project_id = ?';
const USER_PROJECT_IDS = 'SELECT id FROM issues_projects WHERE user_id = ?';
const USER_ISSUE_IDS = `SELECT id FROM issues WHERE project_id IN (${USER_PROJECT_IDS})`;

/** The values of a new dependency edge. */
export interface NewDependency {
  blockedIssueId: number;
  blockingIssueId: number;
  createdAt: Date;
  /** Set only when both sides are already linked and the push is confirmed in the same write (sync, Step 3). */
  syncedAt?: Date | null;
}

/**
 * The queries of `issues_dependencies` shared by the dependency routes, the sync reconcile and
 * every module cascade (issue delete, project delete, `user.deleted`). Every write runs in the
 * caller's transaction, after the caller took the earlier locks of the module's order (projects,
 * issues). There is no stored inverse: "what does issue X block" is always
 * `listBlocking` (`WHERE blocking_issue_id = X`), never a separate table.
 */
@Injectable()
export class IssueDependencyStore {
  /**
   * @param {Repository<IssueDependency>} dependencies - The default-connection repository.
   * @param {IssueMarkers} markers - Bumps a blocked issue's pending-write marker (sync, Step 3).
   */
  constructor(
    @InjectRepository(IssueDependency) private readonly dependencies: Repository<IssueDependency>,
    private readonly markers: IssueMarkers,
  ) {}

  /**
   * The dependency row of a pair, or `null` when it has none.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {number} blockingIssueId - The blocking issue's internal id.
   * @param {{ lock: boolean }} options - `lock` takes `FOR UPDATE` on the row.
   * @returns {Promise<IssueDependency | null>} The row, or `null`.
   */
  findPair(
    manager: EntityManager,
    blockedIssueId: number,
    blockingIssueId: number,
    options: { lock: boolean } = { lock: false },
  ): Promise<IssueDependency | null> {
    return manager.getRepository(IssueDependency).findOne({
      where: { blockedIssueId, blockingIssueId },
      ...(options.lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
  }

  /**
   * Every issue that blocks the given one, oldest first. A duplicate add is refused by the unique
   * index, not filtered here.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @returns {Promise<IssueDependency[]>} The rows, by ascending id.
   */
  listBlockedBy(manager: EntityManager, blockedIssueId: number): Promise<IssueDependency[]> {
    return manager.getRepository(IssueDependency).find({ where: { blockedIssueId }, order: { id: 'ASC' } });
  }

  /**
   * Every issue the given one blocks (the reverse direction): always a local query, never a
   * GitHub call (`sync.md#github-service-operations-integrations-module`).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} blockingIssueId - The blocking issue's internal id.
   * @returns {Promise<IssueDependency[]>} The rows, by ascending id.
   */
  listBlocking(manager: EntityManager, blockingIssueId: number): Promise<IssueDependency[]> {
    return manager.getRepository(IssueDependency).find({ where: { blockingIssueId }, order: { id: 'ASC' } });
  }

  /**
   * Inserts a dependency edge. A violation of the unique pair index surfaces as the driver's
   * duplicate-entry error, for the caller to classify (`ISSUE_DEPENDENCY_ALREADY_EXISTS`).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {NewDependency} values - The edge's values.
   * @returns {Promise<IssueDependency>} The saved row, with its internal id.
   */
  insert(manager: EntityManager, values: NewDependency): Promise<IssueDependency> {
    const repository = manager.getRepository(IssueDependency);

    return repository.save(repository.create({
      blockedIssueId: values.blockedIssueId,
      blockingIssueId: values.blockingIssueId,
      createdAt: values.createdAt,
      syncedAt: values.syncedAt ?? null,
      syncFailedReason: null,
    }));
  }

  /**
   * Deletes the dependency row of a pair.
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @param {number} blockingIssueId - The blocking issue's internal id.
   * @returns {Promise<boolean>} `true` when a row was deleted.
   */
  async deleteByPair(manager: EntityManager, blockedIssueId: number, blockingIssueId: number): Promise<boolean> {
    const result = await manager.getRepository(IssueDependency).delete({ blockedIssueId, blockingIssueId });

    return (result.affected ?? 0) > 0;
  }

  /**
   * Forgets the push state of every row where the given issue is either side: unlinking makes
   * them local-only again (`specs/issue-dependencies/model.md`), so a later link pushes them anew.
   * @param {EntityManager} manager - The unlink transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<void>}
   */
  async resetForIssue(manager: EntityManager, issueId: number): Promise<void> {
    await manager.query(
      'UPDATE issues_dependencies SET synced_at = NULL, sync_failed_reason = NULL WHERE blocked_issue_id = ? OR blocking_issue_id = ?',
      [issueId, issueId],
    );
  }

  /**
   * Locks (`FOR UPDATE`) every dependency row where the given issue is either side: the next step
   * of the module's lock order after its issue row (`docs/agents/modules/issues/data-model.md#cleanup`).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<void>}
   */
  async lockForIssue(manager: EntityManager, issueId: number): Promise<void> {
    await manager.query(
      'SELECT id FROM issues_dependencies WHERE blocked_issue_id = ? OR blocking_issue_id = ? FOR UPDATE',
      [issueId, issueId],
    );
  }

  /**
   * Deletes every dependency row where the given issue is either side (the issue-delete cascade).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} issueId - The issue's internal id.
   * @returns {Promise<void>}
   */
  async deleteForIssue(manager: EntityManager, issueId: number): Promise<void> {
    await manager.query('DELETE FROM issues_dependencies WHERE blocked_issue_id = ? OR blocking_issue_id = ?', [issueId, issueId]);
  }

  /**
   * Locks (`FOR UPDATE`) every dependency row of a project's issues (the project-delete cascade,
   * after its issues are already locked).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<void>}
   */
  async lockForProjectIssues(manager: EntityManager, projectId: number): Promise<void> {
    await manager.query(
      `SELECT id FROM issues_dependencies WHERE blocked_issue_id IN (${PROJECT_ISSUE_IDS}) OR blocking_issue_id IN (${PROJECT_ISSUE_IDS}) FOR UPDATE`,
      [projectId, projectId],
    );
  }

  /**
   * Deletes every dependency row of a project's issues (the project-delete cascade).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<void>}
   */
  async deleteForProjectIssues(manager: EntityManager, projectId: number): Promise<void> {
    await manager.query(
      `DELETE FROM issues_dependencies WHERE blocked_issue_id IN (${PROJECT_ISSUE_IDS}) OR blocking_issue_id IN (${PROJECT_ISSUE_IDS})`,
      [projectId, projectId],
    );
  }

  /**
   * Locks (`FOR UPDATE`) every dependency row of a user's issues (the `user.deleted` cascade,
   * after their issues are already locked).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} userId - The user.
   * @returns {Promise<void>}
   */
  async lockForUserIssues(manager: EntityManager, userId: number): Promise<void> {
    await manager.query(
      `SELECT id FROM issues_dependencies WHERE blocked_issue_id IN (${USER_ISSUE_IDS}) OR blocking_issue_id IN (${USER_ISSUE_IDS}) FOR UPDATE`,
      [userId, userId],
    );
  }

  /**
   * Deletes every dependency row of a user's issues (the `user.deleted` cascade).
   * @param {EntityManager} manager - The transaction's manager.
   * @param {number} userId - The user.
   * @returns {Promise<void>}
   */
  async deleteForUserIssues(manager: EntityManager, userId: number): Promise<void> {
    await manager.query(
      `DELETE FROM issues_dependencies WHERE blocked_issue_id IN (${USER_ISSUE_IDS}) OR blocking_issue_id IN (${USER_ISSUE_IDS})`,
      [userId, userId],
    );
  }

  /**
   * Scans a dependency's counterpart touching an issue that just gained a link, bumping the
   * blocked issue's marker for every row whose counterpart is now also linked
   * (`sync.md#push-local-edge-github`, "creation while one side unlinked").
   * @param {EntityManager} manager - The backfill's transaction manager.
   * @param {number} issueId - The issue whose link just transitioned to linked.
   * @param {Date} now - The instant of the marker bump.
   * @returns {Promise<number[]>} The distinct link ids whose marker was bumped.
   */
  async backfillOnLink(manager: EntityManager, issueId: number, now: Date): Promise<number[]> {
    const rows: Array<{ blocked_issue_id: number }> = await manager.query(
      'SELECT DISTINCT d.blocked_issue_id FROM issues_dependencies d '
      + 'WHERE d.synced_at IS NULL AND d.sync_failed_reason IS NULL AND (d.blocked_issue_id = ? OR d.blocking_issue_id = ?) '
      + 'AND EXISTS (SELECT 1 FROM issues_github_links WHERE issue_id = d.blocked_issue_id) '
      + 'AND EXISTS (SELECT 1 FROM issues_github_links WHERE issue_id = d.blocking_issue_id)',
      [issueId, issueId],
    );
    const linkIds: number[] = [];

    for (const row of rows) {
      const linkId = await this.markers.upsertForEdit(manager, row.blocked_issue_id, now);

      if (linkId !== null) linkIds.push(linkId);
    }

    return linkIds;
  }
}
