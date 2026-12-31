import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { DependencySyncFailedReason, DependencySyncState, IssueDependencyEntry } from './types/issues-api.types.js';

/** One joined row of a dependency list, before the sync state is derived. */
interface DependencyRow {
  id: number;
  created_at: Date;
  synced_at: Date | null;
  sync_failed_reason: string | null;
  issue_uuid: string;
  issue_title: string;
  issue_state: string;
  project_uuid: string;
  counterpart_linked: number | string;
}

// The counterpart is the blocking issue for `blocked-by.json`.
const BLOCKED_BY_SQL = 'SELECT d.id, d.created_at, d.synced_at, d.sync_failed_reason, '
  + 'i.uuid AS issue_uuid, i.title AS issue_title, i.state AS issue_state, p.uuid AS project_uuid, '
  + 'EXISTS (SELECT 1 FROM issues_github_links l WHERE l.issue_id = i.id) AS counterpart_linked '
  + 'FROM issues_dependencies d JOIN issues i ON i.id = d.blocking_issue_id JOIN issues_projects p ON p.id = i.project_id '
  + 'WHERE d.blocked_issue_id = ? ORDER BY d.id ASC';

// The counterpart is the blocked issue for `blocking.json` (the reverse direction, always local).
const BLOCKING_SQL = 'SELECT d.id, d.created_at, d.synced_at, d.sync_failed_reason, '
  + 'i.uuid AS issue_uuid, i.title AS issue_title, i.state AS issue_state, p.uuid AS project_uuid, '
  + 'EXISTS (SELECT 1 FROM issues_github_links l WHERE l.issue_id = i.id) AS counterpart_linked '
  + 'FROM issues_dependencies d JOIN issues i ON i.id = d.blocked_issue_id JOIN issues_projects p ON p.id = i.project_id '
  + 'WHERE d.blocking_issue_id = ? ORDER BY d.id ASC';

const SELF_LINKED_SQL = 'SELECT EXISTS (SELECT 1 FROM issues_github_links WHERE issue_id = ?) AS self_linked';

/**
 * Builds the `blocked-by.json`/`blocking.json` array
 * (`docs/agents/backend/routes/issues/dependencies.md#dependency-object`): each row's counterpart issue
 * (uuid, title, state, project uuid — never an internal or GitHub id), and the derived
 * `syncState`, computed at read time and never stored verbatim. Both directions join the
 * counterpart issue and project once; "what does issue X block" never calls GitHub
 * (`sync.md#dependencies`).
 */
@Injectable()
export class IssueDependencyPresenter {
  /**
   * @param {DataSource} dataSource - The default connection, for reads outside a transaction.
   */
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Every issue that blocks `blockedIssueId` (`blocked-by.json`).
   * @param {number} blockedIssueId - The blocked issue's internal id.
   * @returns {Promise<IssueDependencyEntry[]>} The entries, oldest first.
   */
  blockedBy(blockedIssueId: number): Promise<IssueDependencyEntry[]> {
    return this.#present(BLOCKED_BY_SQL, blockedIssueId);
  }

  /**
   * Every issue `blockingIssueId` blocks (`blocking.json`, read-only, the reverse direction).
   * @param {number} blockingIssueId - The blocking issue's internal id.
   * @returns {Promise<IssueDependencyEntry[]>} The entries, oldest first.
   */
  blocking(blockingIssueId: number): Promise<IssueDependencyEntry[]> {
    return this.#present(BLOCKING_SQL, blockingIssueId);
  }

  /**
   * @param {string} sql - `BLOCKED_BY_SQL` or `BLOCKING_SQL`.
   * @param {number} selfIssueId - The issue id the list is for (the `WHERE` parameter).
   * @returns {Promise<IssueDependencyEntry[]>} The entries, oldest first.
   */
  async #present(sql: string, selfIssueId: number): Promise<IssueDependencyEntry[]> {
    const rows: DependencyRow[] = await this.dataSource.manager.query(sql, [selfIssueId]);

    if (rows.length === 0) return [];

    const selfLinked = await this.#selfLinked(selfIssueId);

    return rows.map((row) => entryOf(row, selfLinked));
  }

  /**
   * @param {number} issueId - The issue whose own link existence is checked.
   * @returns {Promise<boolean>} `true` when it has a link row, in any status.
   */
  async #selfLinked(issueId: number): Promise<boolean> {
    const rows: Array<{ self_linked: number | string }> = await this.dataSource.manager.query(SELF_LINKED_SQL, [issueId]);

    // The driver may answer `EXISTS` as a string, and `'0'` is truthy.
    return Number(rows[0]?.self_linked) === 1;
  }
}

/**
 * @param {DependencyRow} row - The joined row.
 * @param {boolean} selfLinked - Whether the issue the list is for has a link row.
 * @returns {IssueDependencyEntry} The wire shape.
 */
function entryOf(row: DependencyRow, selfLinked: boolean): IssueDependencyEntry {
  const bothLinked = selfLinked && Number(row.counterpart_linked) === 1;

  const syncState = syncStateOf(row, bothLinked);

  return {
    issue: { id: row.issue_uuid, title: row.issue_title, state: row.issue_state, projectId: row.project_uuid },
    createdAt: row.created_at.toISOString(),
    syncState,
    syncFailedReason: syncState === 'failed' ? row.sync_failed_reason as DependencySyncFailedReason : null,
  };
}

/**
 * @param {DependencyRow} row - The joined row.
 * @param {boolean} bothLinked - Whether both sides have a link row.
 * @returns {DependencySyncState} `local` while a side is unlinked, else `failed` > `synced` > `pending`.
 */
function syncStateOf(row: DependencyRow, bothLinked: boolean): DependencySyncState {
  if (!bothLinked) return 'local';
  if (row.sync_failed_reason !== null) return 'failed';

  return row.synced_at !== null ? 'synced' : 'pending';
}
