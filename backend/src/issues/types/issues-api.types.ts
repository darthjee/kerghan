import type { IssueState } from '../entities/issue.entity.js';
import type { ImportView } from '../issue-import-view.js';
import type { IssueResponse, IssuesPagination } from '../issue-response.js';

/**
 * The typed inputs of the IssuesService (`docs/agents/backend/routes/issues/issues.md`): plain values,
 * no DTO classes and no HTTP types. The controller owns validation and response shaping.
 */

/** The listing's state filter. */
export type IssueStateFilter = IssueState | 'all';

/** The issues listing's validated input. */
export interface ListIssuesInput {
  /** 1-based page. */
  page: number;
  perPage: number;
  state: IssueStateFilter;
  /** Trimmed literal substring of the title; empty means no search. */
  search: string;
}

/** The cross-project title search's validated input. */
export interface SearchIssuesInput {
  /** 1-based page. */
  page: number;
  perPage: number;
  /** Trimmed literal substring of the title; empty means no search. */
  search: string;
}

/** One match of the cross-project search: public ids only, never a body. */
export interface IssueSearchResult {
  id: string;
  title: string;
  state: IssueState;
  projectId: string;
  projectName: string;
}

/** `issues/search.json`'s body. */
export interface IssueSearchResponse {
  issues: IssueSearchResult[];
  pagination: IssuesPagination;
}

/** Create's input; `body` is already normalized (`''` becomes `null`). */
export interface CreateIssueInput {
  title: string;
  body: string | null;
  state: IssueState;
  /** The label set; absent means none. */
  labels?: string[];
}

/** Edit's input: an absent member is left as it is; `body: null` clears it. */
export interface EditIssueInput {
  title?: string;
  body?: string | null;
  state?: IssueState;
  /** Replaces the whole label set. */
  labels?: string[];
}

/** Import's input: the GitHub issue number to import into the project. */
export interface ImportIssueInput {
  number: number;
}

/** Attach's input: the GitHub number, and the `updatedAt` instant the caller confirmed, if any. */
export interface AttachIssueInput {
  number: number;
  confirmUpdatedAt?: Date;
}

/** Bulk close/reopen's input: the lowercased issue uuids, in request order, and the target state. */
export interface BulkIssueStateInput {
  issueIds: string[];
  state: IssueState;
}

/** Bulk close/reopen's wire shape: each requested id lands in exactly one of the three lists. */
export interface BulkIssueStateResponse {
  state: IssueState;
  changed: string[];
  unchanged: string[];
  notFound: string[];
}

/** Unlink's input. */
export interface UnlinkIssueInput {
  discardUnsentChanges: boolean;
}

/** Unlink's wire shape: the unlinked issue, and whether unsent changes were dropped. */
export interface UnlinkIssueResponse {
  issue: IssueResponse;
  droppedUnsentChanges: boolean;
}

/** What a sync trigger answers: the HTTP status (`200` when nothing was enqueued, else `202`) and the body. */
export interface TriggerResult<T> {
  status: number;
  body: T;
}

/** T2's wire shape: the issue, and whether the refresh was skipped because the link is already fresh. */
export interface RefreshIssueResponse {
  issue: IssueResponse;
  alreadyFresh: boolean;
}

/** The bulk import start's wire shape. */
export interface ImportResponse {
  import: ImportView;
}

/** The bulk import status's wire shape: `null` when the project was never imported. */
export interface ImportStatusResponse {
  import: ImportView | null;
}

/**
 * T3's wire shape: how many reconciles were enqueued, how many fresh links were skipped, and the
 * project's import state.
 */
export interface RefreshProjectResponse {
  enqueued: number;
  skippedFresh: number;
  import: ImportView | null;
}

/** T4's wire shape: the issue, after the reset. */
export interface RetrySyncResponse {
  issue: IssueResponse;
}

/** The counterpart issue of a dependency entry: only what the list needs to display, never an internal id. */
export interface DependencyIssueResponse {
  id: string;
  title: string;
  state: string;
  projectId: string;
}

/** How a dependency edge reads, derived at request time, never stored verbatim (`data-model.md#issues_dependencies`, `dependencies.md#dependency-object`). */
export type DependencySyncState = 'local' | 'pending' | 'synced' | 'failed';

/** Why a dependency's push failed; `null` unless `syncState` is `failed`. */
export type DependencySyncFailedReason = 'retries_exhausted' | 'forbidden' | 'validation_failed';

/** One row of `blocked-by.json`/`blocking.json` (`dependencies.md#dependency-object`). */
export interface IssueDependencyEntry {
  issue: DependencyIssueResponse;
  createdAt: string;
  syncState: DependencySyncState;
  syncFailedReason: DependencySyncFailedReason | null;
}

/** `blocked-by.json`'s body: every issue that blocks `:issueId`. */
export interface BlockedByListResponse {
  blockedBy: IssueDependencyEntry[];
}

/** `blocking.json`'s body (read-only): every issue `:issueId` blocks. */
export interface BlockingListResponse {
  blocking: IssueDependencyEntry[];
}

/** `blocked-by/add.json` and `/remove.json`'s body: the refreshed list plus its count, so the caller never needs a second read. */
export interface BlockedByWriteResponse {
  blockedBy: IssueDependencyEntry[];
  blockedByCount: number;
}

/** `blocked-by/add.json`'s input: the other issue's public uuid. */
export interface BlockedByAddInput {
  blockingIssueId: string;
}

/** `blocked-by/remove.json`'s input: the other issue's public uuid. */
export interface BlockedByRemoveInput {
  blockingIssueId: string;
}

/** How a parent/sub-issue relationship reads, derived at request time; `local` also covers a cross-owner pair. */
export type SubIssueSyncState = DependencySyncState;

/** The parent of an issue, or one of its sub-issues: only what a list needs, never an internal or GitHub id. */
export interface IssueRelativeResponse {
  id: string;
  title: string;
  state: string;
  projectId: string;
  syncState: SubIssueSyncState;
  syncFailedReason: DependencySyncFailedReason | null;
}

/** `sub-issues.json`'s body: the direct sub-issues, oldest relationship first. */
export interface SubIssuesResponse {
  subIssues: IssueRelativeResponse[];
}

/** `parent/set.json` and `/remove.json`'s body: the child, refreshed. */
export interface ParentWriteResponse {
  issue: IssueResponse;
}

/** `parent/set.json`'s input: the parent's public uuid. */
export interface ParentSetInput {
  parentIssueId: string;
}

/** The validated input of `next.json`. */
export interface NextIssueInput {
  /** `owner/name`. Required without a `queue`; with one, it narrows it. */
  repository?: string;
  /** The public uuid of one of the caller's queues; `undefined` means no queue. */
  queue?: string;
  labels: string[];
  excludeLabels: string[];
  /** The public uuid of one of the caller's issues, or `null`. */
  epic: string | null;
  priorityLabels: string[];
  /** Present means claim the returned issue. */
  claim: { leaseSeconds: number } | null;
}

/** A claim as handed to its holder: the only shape that carries the claim id. */
export interface IssueClaimResponse {
  id: string;
  expiresAt: string;
}

/** The `next.json` body. */
export interface NextIssueResponse {
  issue: IssueResponse | null;
  claim: IssueClaimResponse | null;
  blockedCount: number;
  claimedCount: number;
}

/** The validated input of a release. */
export interface ReleaseClaimInput {
  /** The claim id, lowercased, or `null` to release whatever claim there is. */
  claimId: string | null;
}

/** The validated input of a renewal. */
export interface RenewClaimInput {
  claimId: string;
  leaseSeconds: number;
}

/** The renewal body. */
export interface RenewClaimResponse {
  claim: IssueClaimResponse;
}
