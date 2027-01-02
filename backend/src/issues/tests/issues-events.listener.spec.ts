import type { DataSource, EntityManager } from 'typeorm';
import type { LoggerService } from '../../core/logger.service.js';
import { IssueClaimStore } from '../issue-claim-store.js';
import type { IssueDependencyStore } from '../issue-dependency-store.js';
import { IssueImportSkipStore } from '../issue-import-skip-store.js';
import { IssueImportStore } from '../issue-import-store.js';
import { IssueLabelStore } from '../issue-label-store.js';
import { IssueQueueCleanup } from '../issue-queue-cleanup.js';
import { IssueQueueEntryStore } from '../issue-queue-entry-store.js';
import { IssueSubIssueStore } from '../issue-sub-issue-store.js';
import { IssuesEventsListener } from '../issues-events.listener.js';

// The same subqueries `USER_ISSUE_IDS` builds in the real listener, duplicated here only for the double below.
const USER_ISSUE_IDS = 'SELECT id FROM issues WHERE project_id IN (SELECT id FROM issues_projects WHERE user_id = ?)';

/** A dependency-store double whose user-cascade methods issue the same `manager.query` shape as the real store. */
function fakeDependencies(): IssueDependencyStore {
  return {
    lockForUserIssues: jest.fn(async (manager: EntityManager, userId: number) => {
      await manager.query(
        `SELECT id FROM issues_dependencies WHERE blocked_issue_id IN (${USER_ISSUE_IDS}) OR blocking_issue_id IN (${USER_ISSUE_IDS}) FOR UPDATE`,
        [userId, userId],
      );
    }),
    deleteForUserIssues: jest.fn(async (manager: EntityManager, userId: number) => {
      await manager.query(
        `DELETE FROM issues_dependencies WHERE blocked_issue_id IN (${USER_ISSUE_IDS}) OR blocking_issue_id IN (${USER_ISSUE_IDS})`,
        [userId, userId],
      );
    }),
  } as unknown as IssueDependencyStore;
}

function build(transaction: jest.Mock): { listener: IssuesEventsListener; error: jest.Mock } {
  const error = jest.fn();
  const listener = new IssuesEventsListener(
    { transaction } as unknown as DataSource,
    { error } as unknown as LoggerService,
    fakeDependencies(),
    new IssueLabelStore({} as never),
    new IssueSubIssueStore(),
    new IssueImportStore(),
    new IssueImportSkipStore(),
    new IssueClaimStore({} as never, {} as never),
    new IssueQueueCleanup(new IssueQueueEntryStore()),
  );

  return { listener, error };
}

describe('IssuesEventsListener.onUserDeleted', () => {
  it('locks projects, issues, dependencies, sub-issues, links, markers, then reads the queues and deletes children first, all scoped to the user', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const transaction = jest.fn(async (_isolation: string, work: (manager: EntityManager) => Promise<void>) => (
      work({ query } as unknown as EntityManager)
    ));
    const { listener } = build(transaction);

    await listener.onUserDeleted({ userId: 7 });

    const statements = query.mock.calls.map(([sql]) => String(sql));

    expect(statements.map((sql) => sql.match(/(?:FROM|DELETE FROM) (\w+)/)?.[1])).toEqual([
      'issues_projects', 'issues', 'issues_dependencies', 'issues_sub_issues', 'issues_github_links', 'issues_pending_writes',
      'issues_pending_writes', 'issues_github_links', 'issues_dependencies', 'issues_sub_issues', 'issues_labels', 'issues_queues',
      'issues_claims', 'issues',
      'issues_imports', 'issues_import_skips', 'issues_projects',
    ]);
    expect(statements.slice(0, 6).every((sql) => sql.endsWith('FOR UPDATE'))).toBe(true);
    expect(statements.slice(6).filter((sql) => !sql.startsWith('DELETE'))).toEqual([
      'SELECT id FROM issues_queues WHERE user_id = ?',
    ]);
    expect(query.mock.calls.every(([, params]) => (params as number[])[0] === 7)).toBe(true);
  });

  it('logs a failure with safe fields only and never rethrows', async () => {
    const transaction = jest.fn().mockRejectedValue(new TypeError('secret detail'));
    const { listener, error } = build(transaction);

    await expect(listener.onUserDeleted({ userId: 7 })).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledWith('issues user.deleted cleanup failed', {
      context: 'IssuesEventsListener',
      userId: 7,
      errorClass: 'TypeError',
    });
  });
});
