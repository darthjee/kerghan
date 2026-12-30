/**
 * The typed, normalised results of the issue operations of the exported
 * `IntegrationsGithubService` and `IntegrationsGithubIssueWriter`
 * (see `docs/agents/modules/issues/sync.md#github-issue-client-operations`). They are
 * part of the module's export surface: no credential, minted token, `secret_iv`,
 * URL or GitHub body ever appears in them.
 */
import type { RepoFailure } from './github-repo-results.js';

/** The repository an issue operation targets: the repository row's id and names. */
export interface GithubIssueRepo {
  githubId: number;
  owner: string;
  name: string;
}

/** One GitHub issue, reduced to the fields the Issues model stores. */
export interface GithubIssue {
  id: number;
  number: number;
  title: string;
  /** Verbatim, except that a missing or blank body is `null`. */
  body: string | null;
  state: 'open' | 'closed';
  updatedAt: Date;
  /** `true` when GitHub's object has a `pull_request` member. */
  isPullRequest: boolean;
  /** The label names: no two share a `labelKey`, and none is too long to store. */
  labels: string[];
}

/** One entry of the open-issue listing. */
export interface GithubOpenIssue extends GithubIssue {
  /** Whether the entry hints at a parent or blockers, or lacks the fields that would tell. */
  needsReconcile: boolean;
}

/** One page of a repository's open issues (`GET /repos/{owner}/{name}/issues`). */
export type OpenIssuePageResult =
  /** `ignored` counts the entries that could not be parsed. */
  | { kind: 'ok'; issues: GithubOpenIssue[]; ignored: number; hasNext: boolean }
  | IssueFailure
  | RepoFailure;

/** The only fields the writer may send. */
export interface GithubIssueChanges {
  title?: string;
  body?: string | null;
  state?: 'open' | 'closed';
}

/** The new names of a repository whose issue was reached through a rename redirect. */
export interface RenamedTo {
  owner: string;
  name: string;
}

/** The failure kinds specific to issue operations. */
export type IssueFailure =
  | { kind: 'not_found' }
  | { kind: 'gone' }
  | { kind: 'moved' }
  | { kind: 'forbidden' };

/** One issue read (`GET /repos/{owner}/{name}/issues/{number}`). */
export type IssueResult =
  | { kind: 'ok'; issue: GithubIssue; etag: string | null; renamedTo?: RenamedTo }
  | { kind: 'not_modified' }
  | IssueFailure
  | RepoFailure;

/** One issue written (`PATCH /repos/{owner}/{name}/issues/{number}`). */
export type IssueUpdateResult =
  | { kind: 'ok'; issue: GithubIssue; renamedTo?: RenamedTo }
  | IssueFailure
  | RepoFailure;

/** The issues-access probe (`GET /repos/{owner}/{name}/issues?per_page=1`). */
export type IssueProbeResult =
  | { kind: 'ok' }
  | { kind: 'not_found' }
  | { kind: 'forbidden' }
  | RepoFailure;

/** The failure kinds specific to the "blocked by" dependency operations. */
export type DependencyFailure =
  | { kind: 'not_found' }
  | { kind: 'forbidden' }
  | { kind: 'unprocessable' };

/** The failure kinds specific to the label writes. */
export type LabelFailure =
  | { kind: 'not_found' }
  | { kind: 'gone' }
  | { kind: 'forbidden' }
  | { kind: 'unprocessable' };

/** `addLabels`: `labels` are all the issue's label names after the write, as GitHub spells them. */
export type AddLabelsResult =
  | { kind: 'ok'; labels: string[] }
  | LabelFailure
  | RepoFailure;

/** `removeLabel`. A `not_found` means the label is already off the issue. */
export type RemoveLabelResult =
  | { kind: 'ok' }
  | LabelFailure
  | RepoFailure;

/** `getBlockedBy` (`GET /repos/{owner}/{name}/issues/{number}/dependencies/blocked_by`). */
export type BlockedByResult =
  | { kind: 'ok'; blockingIds: number[] }
  | DependencyFailure
  | RepoFailure;

/** `addBlockedBy` / `removeBlockedBy` (the two dependency writes). */
export type DependencyWriteResult =
  | { kind: 'ok' }
  | DependencyFailure
  | RepoFailure;

/** `getParentIssue` (`GET .../issues/{number}/parent`). A `not_found` means the issue has no parent. */
export type ParentIssueResult =
  | { kind: 'ok'; parentId: number }
  | DependencyFailure
  | RepoFailure;

/** `addSubIssue` / `removeSubIssue` (the two sub-issue writes). */
export type SubIssueWriteResult =
  | { kind: 'ok' }
  | DependencyFailure
  | RepoFailure;
