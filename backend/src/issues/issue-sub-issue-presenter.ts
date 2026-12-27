import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { DependencySyncFailedReason, IssueRelativeResponse, SubIssueSyncState } from './types/issues-api.types.js';
import type { RepositorySummary } from '../repositories/repositories.public.js';
import { RepositoriesService } from '../repositories/repositories.service.js';

/** One relationship, joined with both sides, before the sync state is derived. */
interface RelativeRow {
  issue_id: number;
  synced_at: Date | null;
  sync_failed_reason: string | null;
  issue_uuid: string;
  issue_title: string;
  issue_state: string;
  project_uuid: string;
  user_id: number;
  repository_id: number | null;
  other_repository_id: number | null;
  relative_linked: number | string;
  self_linked: number | string;
}

// `issue_id` is the issue asked about; the joined issue is its relative (the parent here).
const PARENTS_SQL = 'SELECT s.child_issue_id AS issue_id, s.synced_at, s.sync_failed_reason, '
  + 'i.uuid AS issue_uuid, i.title AS issue_title, i.state AS issue_state, p.uuid AS project_uuid, p.user_id, '
  + 'p.repository_id, op.repository_id AS other_repository_id, '
  + 'EXISTS (SELECT 1 FROM issues_github_links l WHERE l.issue_id = i.id) AS relative_linked, '
  + 'EXISTS (SELECT 1 FROM issues_github_links l WHERE l.issue_id = o.id) AS self_linked '
  + 'FROM issues_sub_issues s JOIN issues i ON i.id = s.parent_issue_id JOIN issues_projects p ON p.id = i.project_id '
  + 'JOIN issues o ON o.id = s.child_issue_id JOIN issues_projects op ON op.id = o.project_id '
  + 'WHERE s.child_issue_id IN (?) ORDER BY s.id ASC';

// The reverse direction: the joined issue is a sub-issue of `issue_id`.
const SUB_ISSUES_SQL = 'SELECT s.parent_issue_id AS issue_id, s.synced_at, s.sync_failed_reason, '
  + 'i.uuid AS issue_uuid, i.title AS issue_title, i.state AS issue_state, p.uuid AS project_uuid, p.user_id, '
  + 'p.repository_id, op.repository_id AS other_repository_id, '
  + 'EXISTS (SELECT 1 FROM issues_github_links l WHERE l.issue_id = i.id) AS relative_linked, '
  + 'EXISTS (SELECT 1 FROM issues_github_links l WHERE l.issue_id = o.id) AS self_linked '
  + 'FROM issues_sub_issues s JOIN issues i ON i.id = s.child_issue_id JOIN issues_projects p ON p.id = i.project_id '
  + 'JOIN issues o ON o.id = s.parent_issue_id JOIN issues_projects op ON op.id = o.project_id '
  + 'WHERE s.parent_issue_id = ? ORDER BY s.id ASC';

const COUNTS_SQL = 'SELECT parent_issue_id, COUNT(*) AS total FROM issues_sub_issues WHERE parent_issue_id IN (?) GROUP BY parent_issue_id';

/**
 * Builds the `parent` and `subIssueCount` members of the issue responses and the `sub-issues.json`
 * list (`docs/agents/specs/next-workable-issue/sub-issues.md#api`), with a constant number of reads
 * per call. Only issue ids that `IssuesAccess` already resolved are ever passed in.
 */
@Injectable()
export class IssueSubIssuePresenter {
  /**
   * @param {DataSource} dataSource - The default connection, for reads outside a transaction.
   * @param {RepositoriesService} repositories - The repository owners.
   */
  constructor(
    private readonly dataSource: DataSource,
    private readonly repositories: RepositoriesService,
  ) {}

  /**
   * The parent of each issue.
   * @param {number[]} issueIds - The internal ids of the issues being presented.
   * @returns {Promise<Map<number, IssueRelativeResponse>>} The parents by sub-issue id.
   */
  async parents(issueIds: number[]): Promise<Map<number, IssueRelativeResponse>> {
    if (issueIds.length === 0) return new Map();

    const rows: RelativeRow[] = await this.dataSource.manager.query(PARENTS_SQL, [issueIds]);

    return new Map(await this.#entries(rows));
  }

  /**
   * The direct sub-issues of an issue.
   * @param {number} parentIssueId - The parent's internal id.
   * @returns {Promise<IssueRelativeResponse[]>} The entries, oldest relationship first.
   */
  async subIssues(parentIssueId: number): Promise<IssueRelativeResponse[]> {
    const rows: RelativeRow[] = await this.dataSource.manager.query(SUB_ISSUES_SQL, [parentIssueId]);

    return (await this.#entries(rows)).map(([, entry]) => entry);
  }

  /**
   * How many direct sub-issues each issue has.
   * @param {number[]} issueIds - The internal ids of the issues being presented.
   * @returns {Promise<Map<number, number>>} The counts; an issue without sub-issues has no entry.
   */
  async counts(issueIds: number[]): Promise<Map<number, number>> {
    if (issueIds.length === 0) return new Map();

    const rows: Array<{ parent_issue_id: number; total: string | number }> = await this.dataSource.manager.query(COUNTS_SQL, [issueIds]);

    return new Map(rows.map((row) => [row.parent_issue_id, Number(row.total)]));
  }

  /**
   * @param {RelativeRow[]} rows - The joined rows, all of one user.
   * @returns {Promise<Array<[number, IssueRelativeResponse]>>} Each row's entry, by the asked issue's id.
   */
  async #entries(rows: RelativeRow[]): Promise<Array<[number, IssueRelativeResponse]>> {
    if (rows.length === 0) return [];

    const repositoryIds = rows.flatMap((row) => [row.repository_id, row.other_repository_id]).filter((id) => id !== null);
    const summaries = repositoryIds.length === 0
      ? new Map<number, RepositorySummary>()
      : await this.repositories.projectSummaries(rows[0].user_id, repositoryIds);

    return rows.map((row) => [row.issue_id, entryOf(row, summaries)]);
  }
}

/**
 * @param {RelativeRow} row - The joined row.
 * @param {Map<number, RepositorySummary>} summaries - The repositories by internal id.
 * @returns {IssueRelativeResponse} The wire shape.
 */
function entryOf(row: RelativeRow, summaries: Map<number, RepositorySummary>): IssueRelativeResponse {
  const syncState = syncStateOf(row, summaries);

  return {
    id: row.issue_uuid,
    title: row.issue_title,
    state: row.issue_state,
    projectId: row.project_uuid,
    syncState,
    syncFailedReason: syncState === 'failed' ? row.sync_failed_reason as DependencySyncFailedReason : null,
  };
}

/**
 * @param {RelativeRow} row - The joined row.
 * @param {Map<number, RepositorySummary>} summaries - The repositories by internal id.
 * @returns {SubIssueSyncState} `local` while a side is unlinked or the owners differ, else `failed` > `synced` > `pending`.
 */
function syncStateOf(row: RelativeRow, summaries: Map<number, RepositorySummary>): SubIssueSyncState {
  if (Number(row.relative_linked) !== 1 || Number(row.self_linked) !== 1) return 'local';

  const owners = [row.repository_id, row.other_repository_id]
    .map((id) => (id === null ? undefined : summaries.get(id)?.owner.toLowerCase()));

  if (owners[0] !== undefined && owners[1] !== undefined && owners[0] !== owners[1]) return 'local';
  if (row.sync_failed_reason !== null) return 'failed';

  return row.synced_at !== null ? 'synced' : 'pending';
}
