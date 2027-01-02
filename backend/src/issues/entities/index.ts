import { IssueClaim } from './issue-claim.entity.js';
import { IssueDependency } from './issue-dependency.entity.js';
import { IssueGithubLink } from './issue-github-link.entity.js';
import { IssueImportSkip } from './issue-import-skip.entity.js';
import { IssueImport } from './issue-import.entity.js';
import { IssueLabel } from './issue-label.entity.js';
import { IssuePendingWrite } from './issue-pending-write.entity.js';
import { IssueQueueEntry } from './issue-queue-entry.entity.js';
import { IssueQueue } from './issue-queue.entity.js';
import { IssueSubIssue } from './issue-sub-issue.entity.js';
import { Issue } from './issue.entity.js';
import { IssuesProject } from './issues-project.entity.js';

/** Every entity of the Issues module, for `TypeOrmModule.forFeature` and the DB tier. */
export const ISSUES_ENTITIES = [
  IssuesProject, Issue, IssueGithubLink, IssuePendingWrite, IssueDependency, IssueLabel, IssueSubIssue, IssueImport,
  IssueImportSkip, IssueClaim, IssueQueue, IssueQueueEntry,
];
