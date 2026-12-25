import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { IssueDependency } from './entities/issue-dependency.entity.js';
import { IssueDependencyStore, type NewDependency } from './issue-dependency-store.js';

/** One dependency row relevant to a push or a pull, with the blocking issue's global GitHub id. */
export interface DependencyRow {
  id: number;
  blockingIssueId: number;
  blockingGithubIssueId: number;
}

/** A dependency's valid `sync_failed_reason` values (`docs/agents/specs/issue-dependencies/model.md`). */
export type DependencySyncFailure = 'retries_exhausted' | 'forbidden' | 'validation_failed';

/**
 * The `issues_dependencies` queries specific to the reconcile's push and pull
 * (`docs/agents/specs/issue-dependencies/sync.md`), kept apart from `IssueDependencyStore`'s
 * CRUD/cascade queries to stay under the module's file-size convention. Every write runs in the
 * reconcile's manager, after its own guards already ran.
 */
@Injectable()
export class IssueDependencySyncStore {
  /**
   * @param {IssueDependencyStore} store - `findPair`/`insert`, reused for the pull's create step.
   */
  constructor(private readonly store: IssueDependencyStore) {}

  /**
   * Every unsynced, unfailed dependency row of a blocked issue whose counterpart currently has a
   * link row (any status): what the push diffs against. A live query, so it is itself the
   * push-time "both sides still linked" re-check.
   * @param {EntityManager} manager - The reconcile's manager.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @returns {Promise<DependencyRow[]>} The rows, oldest first.
   */
  listPushCandidates(manager: EntityManager, blockedIssueId: number): Promise<DependencyRow[]> {
    return this.#joinedRows(
      manager,
      'SELECT d.id, d.blocking_issue_id, l.github_issue_id AS github_issue_id '
      + 'FROM issues_dependencies d JOIN issues_github_links l ON l.issue_id = d.blocking_issue_id '
      + 'WHERE d.blocked_issue_id = ? AND d.synced_at IS NULL AND d.sync_failed_reason IS NULL ORDER BY d.id ASC',
      blockedIssueId,
    );
  }

  /**
   * Every locally synced dependency row of a blocked issue, with the blocking issue's global
   * GitHub id: what the pull diffs GitHub's listing against.
   * @param {EntityManager} manager - The pull's manager.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @returns {Promise<DependencyRow[]>} The synced rows.
   */
  listSyncedForPull(manager: EntityManager, blockedIssueId: number): Promise<DependencyRow[]> {
    return this.#joinedRows(
      manager,
      'SELECT d.id, d.blocking_issue_id, l.github_issue_id AS github_issue_id FROM issues_dependencies d '
      + 'JOIN issues_github_links l ON l.issue_id = d.blocking_issue_id WHERE d.blocked_issue_id = ? AND d.synced_at IS NOT NULL',
      blockedIssueId,
    );
  }

  /**
   * The blocking issue's global GitHub id, for a best-effort removal push. `null` when it is no
   * longer linked (the removal is dropped, best-effort).
   * @param {EntityManager} manager - The reconcile's manager.
   * @param {number} blockingIssueId - The blocking issue's internal id.
   * @returns {Promise<number | null>} The id, or `null`.
   */
  async findBlockingGithubId(manager: EntityManager, blockingIssueId: number): Promise<number | null> {
    const rows: Array<{ github_issue_id: string | number }> = await manager.query(
      'SELECT github_issue_id FROM issues_github_links WHERE issue_id = ?',
      [blockingIssueId],
    );

    return rows.length === 0 ? null : Number(rows[0].github_issue_id);
  }

  /**
   * Marks a dependency row pushed and confirmed.
   * @param {EntityManager} manager - The reconcile's manager.
   * @param {number} id - The row's internal id.
   * @param {Date} syncedAt - The confirmation instant.
   * @returns {Promise<void>}
   */
  async markSynced(manager: EntityManager, id: number, syncedAt: Date): Promise<void> {
    await manager.getRepository(IssueDependency).update({ id }, { syncedAt, syncFailedReason: null });
  }

  /**
   * Marks a dependency row's push failed; scoped to this edge only, never the link's own status
   * (`sync.md#failure-is-per-edge`).
   * @param {EntityManager} manager - The reconcile's manager.
   * @param {number} id - The row's internal id.
   * @param {DependencySyncFailure} reason - Why.
   * @returns {Promise<void>}
   */
  async markSyncFailed(manager: EntityManager, id: number, reason: DependencySyncFailure): Promise<void> {
    await manager.getRepository(IssueDependency).update({ id }, { syncFailedReason: reason });
  }

  /**
   * Deletes dependency rows by their internal id (the pull's stale-row cleanup).
   * @param {EntityManager} manager - The pull's manager.
   * @param {number[]} ids - The rows' internal ids.
   * @returns {Promise<void>}
   */
  async deleteByIds(manager: EntityManager, ids: number[]): Promise<void> {
    if (ids.length > 0) await manager.getRepository(IssueDependency).delete(ids);
  }

  /**
   * Creates a local, already-synced row for a remote blocker (the pull's create step), unless a
   * row for the pair already exists (created, or still pending push).
   * @param {EntityManager} manager - The pull's manager.
   * @param {NewDependency} values - The edge's values, with `syncedAt` set.
   * @returns {Promise<void>}
   */
  async createIfMissing(manager: EntityManager, values: Required<NewDependency>): Promise<void> {
    const existing = await this.store.findPair(manager, values.blockedIssueId, values.blockingIssueId);

    if (existing === null) await this.store.insert(manager, values);
  }

  /**
   * The internal id of the linked Kerghan issue a global GitHub id resolves to, scoped to one
   * owner (the pull's ghost-filter: an unmatched id is not representable and is ignored by the
   * caller).
   * @param {EntityManager} manager - The pull's manager.
   * @param {number} userId - The project owner.
   * @param {number} githubId - A global GitHub issue id.
   * @returns {Promise<number | null>} The internal id, or `null`.
   */
  async resolveLinkedIssue(manager: EntityManager, userId: number, githubId: number): Promise<number | null> {
    const rows: Array<{ issue_id: number }> = await manager.query(
      'SELECT issue_id FROM issues_github_links WHERE user_id = ? AND github_issue_id = ? LIMIT 1',
      [userId, githubId],
    );

    return rows.length === 0 ? null : rows[0].issue_id;
  }

  /**
   * @param {EntityManager} manager - The manager.
   * @param {string} sql - The query, selecting `d.id`, `d.blocking_issue_id`, `github_issue_id`.
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @returns {Promise<DependencyRow[]>} The typed rows.
   */
  async #joinedRows(manager: EntityManager, sql: string, blockedIssueId: number): Promise<DependencyRow[]> {
    const rows: Array<{ id: number; blocking_issue_id: number; github_issue_id: string | number }> = await manager.query(sql, [blockedIssueId]);

    return rows.map((row) => ({ id: row.id, blockingIssueId: row.blocking_issue_id, blockingGithubIssueId: Number(row.github_issue_id) }));
  }
}
