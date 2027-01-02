import 'reflect-metadata';
import { getMetadataArgsStorage } from 'typeorm';
import { IssueClaim } from '../entities/issue-claim.entity.js';
import { IssueDependency } from '../entities/issue-dependency.entity.js';
import { IssueGithubLink } from '../entities/issue-github-link.entity.js';
import { IssueImportSkip } from '../entities/issue-import-skip.entity.js';
import { IssueImport } from '../entities/issue-import.entity.js';
import { IssueLabel } from '../entities/issue-label.entity.js';
import { IssuePendingWrite } from '../entities/issue-pending-write.entity.js';
import { IssueQueueEntry } from '../entities/issue-queue-entry.entity.js';
import { IssueQueue } from '../entities/issue-queue.entity.js';
import { IssueSubIssue } from '../entities/issue-sub-issue.entity.js';
import { Issue } from '../entities/issue.entity.js';
import { IssuesProject } from '../entities/issues-project.entity.js';

// The column allowlist of `docs/agents/modules/issues/data-model.md`: a column added to an entity must
// be added here (and to docs/agents/modules/issues/data-model.md) in the same PR. The marker has no payload column.
const ALLOWLIST: Array<[string, new () => object, string[]]> = [
  ['issues_projects', IssuesProject, [
    'id', 'uuid', 'user_id', 'name', 'description', 'repository_id', 'deleted_at', 'deleted_token', 'created_at', 'updated_at',
  ]],
  ['issues', Issue, ['id', 'uuid', 'project_id', 'title', 'body', 'state', 'created_at', 'updated_at']],
  ['issues_github_links', IssueGithubLink, [
    'id', 'user_id', 'issue_id', 'github_issue_id', 'github_number', 'status', 'status_reason', 'base_title', 'base_body',
    'base_state', 'base_labels', 'github_updated_at', 'last_synced_at', 'etag', 'created_at', 'updated_at',
  ]],
  ['issues_pending_writes', IssuePendingWrite, ['id', 'link_id', 'revision', 'marked_at', 'updated_at']],
  ['issues_dependencies', IssueDependency, ['id', 'blocked_issue_id', 'blocking_issue_id', 'created_at', 'synced_at', 'sync_failed_reason']],
  ['issues_labels', IssueLabel, ['id', 'issue_id', 'name', 'name_key', 'created_at']],
  ['issues_sub_issues', IssueSubIssue, ['id', 'parent_issue_id', 'child_issue_id', 'created_at', 'synced_at', 'sync_failed_reason']],
  ['issues_imports', IssueImport, [
    'id', 'project_id', 'state', 'imported', 'skipped', 'cap_reached', 'failure_reason', 'retry_at', 'started_at', 'finished_at',
    'heartbeat_at', 'claimed_at',
  ]],
  ['issues_import_skips', IssueImportSkip, ['id', 'project_id', 'github_issue_id']],
  ['issues_claims', IssueClaim, ['id', 'uuid', 'issue_id', 'expires_at', 'created_at']],
  // Queue tables: docs/agents/specs/issue-queues/data-model.md.
  ['issues_queues', IssueQueue, ['id', 'uuid', 'user_id', 'name', 'created_at', 'updated_at']],
  ['issues_queue_entries', IssueQueueEntry, ['id', 'queue_id', 'issue_id', 'position', 'created_at']],
];

/**
 * @param target - An entity class.
 * @returns Its mapped column names, sorted.
 */
function columnsOf(target: object): string[] {
  return getMetadataArgsStorage().columns
    .filter((column) => column.target === target)
    .map((column) => column.options.name ?? column.propertyName)
    .sort();
}

describe('Issues entity columns (static)', () => {
  it.each(ALLOWLIST)('%s has exactly the allowlisted columns', (_table, entity, columns) => {
    expect(columnsOf(entity)).toEqual([...columns].sort());
  });

  it('gives the marker no payload column', () => {
    expect(columnsOf(IssuePendingWrite)).toEqual(['id', 'link_id', 'marked_at', 'revision', 'updated_at']);
  });
});
