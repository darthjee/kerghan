import { Injectable } from '@nestjs/common';
import { IsNull, type EntityManager } from 'typeorm';
import { IssueImport } from './entities/issue-import.entity.js';
import type { ImportFailureReason } from './issue-import-view.js';

// Named SQL constants only (docs/agents/modules/issues/security.md#review-checklist, item 7).
const USER_PROJECT_IDS = 'SELECT id FROM issues_projects WHERE user_id = ?';

/** What identifies one run: a new start changes `startedAt`. */
export type ImportRun = Pick<IssueImport, 'id' | 'startedAt'>;

/** The counts of a run so far. */
export interface ImportCounts {
  imported: number;
  skipped: number;
  capReached: boolean;
}

/** How a run ended. */
export type ImportEnd =
  | { state: 'done' }
  | { state: 'failed'; failureReason: ImportFailureReason; retryAt?: Date | null };

/**
 * The queries of `issues_imports`. Every write runs in the caller's transaction, after the caller
 * took the project row lock (or, for the claim and the end of a run, as one conditional statement).
 */
@Injectable()
export class IssueImportStore {
  /**
   * @param {EntityManager} manager - The manager to read through.
   * @param {number} projectId - The project's internal id.
   * @param {{ lock: boolean }} options - `lock` reads the committed row `FOR UPDATE`.
   * @returns {Promise<IssueImport | null>} The project's state, or `null` when never imported.
   */
  findByProject(manager: EntityManager, projectId: number, options: { lock: boolean } = { lock: false }): Promise<IssueImport | null> {
    return manager.getRepository(IssueImport).findOne({
      where: { projectId },
      ...(options.lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
  }

  /**
   * Writes a new, unclaimed `running` run over the project's row, inserting it the first time.
   * @param {EntityManager} manager - The transaction holding the project lock.
   * @param {number} projectId - The project's internal id.
   * @param {Date} now - The start instant.
   * @returns {Promise<IssueImport>} The row.
   */
  async start(manager: EntityManager, projectId: number, now: Date): Promise<IssueImport> {
    const repository = manager.getRepository(IssueImport);
    // No locking read: the project lock serializes starts, and a gap lock on a missing row could deadlock two projects.
    const existing = await this.findByProject(manager, projectId);

    return repository.save(repository.create({
      ...(existing === null ? {} : { id: existing.id }),
      projectId,
      state: 'running',
      imported: 0,
      skipped: 0,
      capReached: false,
      failureReason: null,
      retryAt: null,
      startedAt: now,
      finishedAt: null,
      heartbeatAt: now,
      claimedAt: null,
    }));
  }

  /**
   * Takes the run for one job, in one conditional statement.
   * @param {EntityManager} manager - The manager to write through.
   * @param {number} projectId - The project's internal id.
   * @param {Date} now - The claim instant, also the heartbeat.
   * @returns {Promise<IssueImport | null>} The claimed run, or `null` when there is none to take.
   */
  async claim(manager: EntityManager, projectId: number, now: Date): Promise<IssueImport | null> {
    const result = await manager.getRepository(IssueImport).update(
      { projectId, state: 'running', claimedAt: IsNull() },
      { claimedAt: now, heartbeatAt: now },
    );

    return result.affected === 1 ? this.findByProject(manager, projectId) : null;
  }

  /**
   * Stores a page's counts and the heartbeat.
   * @param {EntityManager} manager - The page's transaction.
   * @param {number} id - The row's id.
   * @param {ImportCounts} counts - The totals of the run so far.
   * @param {Date} now - The heartbeat.
   * @returns {Promise<void>}
   */
  async recordPage(manager: EntityManager, id: number, counts: ImportCounts, now: Date): Promise<void> {
    await manager.getRepository(IssueImport).update({ id }, { ...counts, heartbeatAt: now });
  }

  /**
   * Ends a run, only while the row is still that `running` run.
   * @param {EntityManager} manager - The manager to write through.
   * @param {ImportRun} run - The run.
   * @param {ImportEnd & Partial<ImportCounts>} end - How it ended.
   * @param {Date} now - The end instant.
   * @returns {Promise<boolean>} Whether the row was written.
   */
  async finish(manager: EntityManager, run: ImportRun, end: ImportEnd & Partial<ImportCounts>, now: Date): Promise<boolean> {
    const result = await manager.getRepository(IssueImport).update(
      { id: run.id, state: 'running', startedAt: run.startedAt },
      { ...end, finishedAt: now },
    );

    return result.affected === 1;
  }

  /**
   * The project-delete cascade.
   * @param {EntityManager} manager - The deleting transaction's manager.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<void>}
   */
  async deleteForProject(manager: EntityManager, projectId: number): Promise<void> {
    await manager.query('DELETE FROM issues_imports WHERE project_id = ?', [projectId]);
  }

  /**
   * The `user.deleted` cascade; runs before the projects are deleted.
   * @param {EntityManager} manager - The cleanup transaction's manager.
   * @param {number} userId - The user.
   * @returns {Promise<void>}
   */
  async deleteForUser(manager: EntityManager, userId: number): Promise<void> {
    await manager.query(`DELETE FROM issues_imports WHERE project_id IN (${USER_PROJECT_IDS})`, [userId]);
  }
}
