import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { IssueClaimStore } from './issue-claim-store.js';
import { IssueDependencyStore } from './issue-dependency-store.js';
import { IssueImportSkipStore } from './issue-import-skip-store.js';
import { IssueImportStore } from './issue-import-store.js';
import { IssueLabelStore } from './issue-label-store.js';
import { IssueQueueCleanup } from './issue-queue-cleanup.js';
import { IssueSubIssueStore } from './issue-sub-issue-store.js';

const PROJECT_ISSUE_IDS = 'SELECT id FROM issues WHERE project_id = ?';
const PROJECT_LINK_IDS = `SELECT id FROM issues_github_links WHERE issue_id IN (${PROJECT_ISSUE_IDS})`;

/**
 * The queries over a project's issues, links, markers, dependency edges, sub-issue rows, labels and claims that its repository
 * change and its deletion need (`docs/agents/modules/issues/data-model.md#cleanup`). Every one is
 * scoped by the project's internal id and runs inside the caller's transaction, after the caller
 * took the project row lock (the lock order: projects, issues, dependencies, sub-issues, links, markers, queues, queue entries).
 */
@Injectable()
export class ProjectLinks {
  /**
   * @param {IssueDependencyStore} dependencies - The dependency-edge cascade of a project's issues.
   * @param {IssueLabelStore} labels - The label cascade of a project's issues.
   * @param {IssueSubIssueStore} subIssues - The parent/sub-issue cascade of a project's issues.
   * @param {IssueImportStore} imports - The project's import state.
   * @param {IssueImportSkipStore} skips - The project's import skip records.
   * @param {IssueClaimStore} claims - The claim cascade of a project's issues.
   * @param {IssueQueueCleanup} queues - The queue-entry cascade of a project's issues.
   */
  constructor(
    private readonly dependencies: IssueDependencyStore,
    private readonly labels: IssueLabelStore,
    private readonly subIssues: IssueSubIssueStore,
    private readonly imports: IssueImportStore,
    private readonly skips: IssueImportSkipStore,
    private readonly claims: IssueClaimStore,
    private readonly queues: IssueQueueCleanup,
  ) {}

  /**
   * How many of the project's issues are linked to a GitHub issue.
   * @param {EntityManager} manager - The caller's transaction.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<number>} The number of links.
   */
  async count(manager: EntityManager, projectId: number): Promise<number> {
    const rows: Array<{ total: string | number }> = await manager.query(
      `SELECT COUNT(*) AS total FROM issues_github_links WHERE issue_id IN (${PROJECT_ISSUE_IDS})`,
      [projectId],
    );

    return Number(rows[0].total);
  }

  /**
   * Hard-deletes everything under a project, counting the unsent edits first. Takes the locks in
   * the module's order (issues, then links, then markers) and deletes children first: markers,
   * then links, then queue entries (renumbering their queues), then issues, then the import state and skip records. The project row itself is left to the caller.
   * @param {EntityManager} manager - The caller's transaction.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<number>} The number of issues that had a pending marker, counted before the delete.
   */
  async purge(manager: EntityManager, projectId: number): Promise<number> {
    await manager.query(`${PROJECT_ISSUE_IDS} FOR UPDATE`, [projectId]);
    await this.dependencies.lockForProjectIssues(manager, projectId);
    await this.subIssues.lockForProjectIssues(manager, projectId);
    await manager.query(`${PROJECT_LINK_IDS} FOR UPDATE`, [projectId]);
    await manager.query(`SELECT id FROM issues_pending_writes WHERE link_id IN (${PROJECT_LINK_IDS}) FOR UPDATE`, [projectId]);

    const unsent = await this.#unsentIssueCount(manager, projectId);

    await manager.query(`DELETE FROM issues_pending_writes WHERE link_id IN (${PROJECT_LINK_IDS})`, [projectId]);
    await manager.query(`DELETE FROM issues_github_links WHERE issue_id IN (${PROJECT_ISSUE_IDS})`, [projectId]);
    await this.dependencies.deleteForProjectIssues(manager, projectId);
    await this.subIssues.deleteForProjectIssues(manager, projectId);
    await this.labels.deleteForProjectIssues(manager, projectId);
    await this.queues.removeForProject(manager, projectId);
    await this.claims.deleteForProjectIssues(manager, projectId);
    await manager.query('DELETE FROM issues WHERE project_id = ?', [projectId]);
    await this.imports.deleteForProject(manager, projectId);
    await this.skips.deleteForProject(manager, projectId);

    return unsent;
  }

  /**
   * @param {EntityManager} manager - The caller's transaction.
   * @param {number} projectId - The project's internal id.
   * @returns {Promise<number>} The number of the project's issues whose link has a pending marker.
   */
  async #unsentIssueCount(manager: EntityManager, projectId: number): Promise<number> {
    const rows: Array<{ total: string | number }> = await manager.query(
      'SELECT COUNT(DISTINCT link.issue_id) AS total FROM issues_pending_writes marker'
      + ` JOIN issues_github_links link ON link.id = marker.link_id WHERE link.issue_id IN (${PROJECT_ISSUE_IDS})`,
      [projectId],
    );

    return Number(rows[0].total);
  }
}
