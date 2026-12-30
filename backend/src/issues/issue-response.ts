import type { Issue, IssueState } from './entities/issue.entity.js';
import type { DependencyCounts } from './issue-dependency-counts.js';
import type { IssueLinkResponse } from './issue-link-presenter.js';
import type { IssueListRecord } from './issue-store.js';
import type { BulkIssueStateResponse, IssueRelativeResponse } from './types/issues-api.types.js';

/**
 * The wire shapes of the Issues API (`docs/agents/backend/routes/issues/issues.md`). These pure
 * functions are the only path from an issue row to a response: every field is copied explicitly
 * (never spread), so no internal field (the issue `id`, `project_id`) can leak. Dates become ISO
 * strings: `createdAt` keeps second precision (a `datetime` column), `updatedAt` keeps its
 * milliseconds (`datetime(3)`).
 */

/** The issue object (`GET`-style show, create and edit body). */
export interface IssueResponse {
  id: string;
  title: string;
  body: string | null;
  state: string;
  createdAt: string;
  updatedAt: string;
  link: IssueLinkResponse | null;
  blockedByCount: number;
  blockingCount: number;
  /** Label names, ordered by `labelKey`. */
  labels: string[];
  parent: IssueRelativeResponse | null;
  subIssueCount: number;
  /** The unexpired claim, never its id. */
  claim: { expiresAt: string } | null;
}

/** An issue's place in the parent/sub-issue hierarchy. */
export interface IssueFamily {
  parent: IssueRelativeResponse | null;
  subIssueCount: number;
}

/** A listing row: the issue object without `body`. */
export type IssueListRowResponse = Omit<IssueResponse, 'body'>;

/** What a page's rows add to their issues, by issue id. */
export interface IssuePageExtras {
  links: Map<number, IssueLinkResponse>;
  counts: Map<number, DependencyCounts>;
  labels: Map<number, string[]>;
  parents: Map<number, IssueRelativeResponse>;
  subIssueCounts: Map<number, number>;
  /** The expiry of each unexpired claim. */
  claims: Map<number, Date>;
}

/** The pagination block of a listing. */
export interface IssuesPagination {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

/** The listing body. */
export interface IssueListingResponse {
  issues: IssueListRowResponse[];
  pagination: IssuesPagination;
}

/** The delete body. */
export type IssueDeleteResponse = Record<string, never>;

/** The counts member, zero when the issue has no entry in the map (never undefined on the wire). */
const ZERO_COUNTS: DependencyCounts = { blockedByCount: 0, blockingCount: 0 };

/** The family of an issue without parent or sub-issues. */
const NO_FAMILY: IssueFamily = { parent: null, subIssueCount: 0 };

/**
 * @param {Date | undefined} claimedUntil - The expiry of the unexpired claim, if any.
 * @returns {{ expiresAt: string } | null} The `claim` member.
 */
function claimOf(claimedUntil: Date | undefined): { expiresAt: string } | null {
  return claimedUntil ? { expiresAt: claimedUntil.toISOString() } : null;
}

/**
 * The issue object.
 * @param {Issue} issue - The issue row.
 * @param {IssueLinkResponse | undefined} link - Its link object, `undefined` when it has none.
 * @param {DependencyCounts | undefined} counts - Its `blockedByCount`/`blockingCount`, `undefined` meaning zero.
 * @param {string[]} [labels] - Its label names, already ordered.
 * @param {IssueFamily} [family] - Its parent and sub-issue count.
 * @param {Date} [claimedUntil] - The expiry of its unexpired claim.
 * @returns {IssueResponse} The wire shape (`id` is the uuid, `link` is `null` without a link).
 */
export function issueResponse(
  issue: Issue,
  link: IssueLinkResponse | undefined,
  counts?: DependencyCounts,
  labels: string[] = [],
  family: IssueFamily = NO_FAMILY,
  claimedUntil?: Date,
): IssueResponse {
  return {
    id: issue.uuid,
    title: issue.title,
    body: issue.body,
    state: issue.state,
    createdAt: issue.createdAt.toISOString(),
    updatedAt: issue.updatedAt.toISOString(),
    link: link ?? null,
    blockedByCount: (counts ?? ZERO_COUNTS).blockedByCount,
    blockingCount: (counts ?? ZERO_COUNTS).blockingCount,
    labels: [...labels],
    parent: family.parent,
    subIssueCount: family.subIssueCount,
    claim: claimOf(claimedUntil),
  };
}

/**
 * A listing row: the issue object without `body`.
 * @param {IssueListRecord} issue - The row, loaded without its body.
 * @param {IssueLinkResponse | undefined} link - Its link object, `undefined` when it has none.
 * @param {DependencyCounts | undefined} counts - Its `blockedByCount`/`blockingCount`, `undefined` meaning zero.
 * @param {string[]} [labels] - Its label names, already ordered.
 * @param {IssueFamily} [family] - Its parent and sub-issue count.
 * @param {Date} [claimedUntil] - The expiry of its unexpired claim.
 * @returns {IssueListRowResponse} The wire shape.
 */
export function issueListRow(
  issue: IssueListRecord,
  link: IssueLinkResponse | undefined,
  counts?: DependencyCounts,
  labels: string[] = [],
  family: IssueFamily = NO_FAMILY,
  claimedUntil?: Date,
): IssueListRowResponse {
  return {
    id: issue.uuid,
    title: issue.title,
    state: issue.state,
    createdAt: issue.createdAt.toISOString(),
    updatedAt: issue.updatedAt.toISOString(),
    link: link ?? null,
    blockedByCount: (counts ?? ZERO_COUNTS).blockedByCount,
    blockingCount: (counts ?? ZERO_COUNTS).blockingCount,
    labels: [...labels],
    parent: family.parent,
    subIssueCount: family.subIssueCount,
    claim: claimOf(claimedUntil),
  };
}

/**
 * The listing body.
 * @param {IssueListRecord[]} rows - The page's rows, in order.
 * @param {IssuePageExtras} extras - The page's links, dependency counts, labels, families and claims, by issue id.
 * @param {IssuesPagination} pagination - The page and the filtered totals.
 * @returns {IssueListingResponse} `{ issues, pagination }`.
 */
export function issueListingResponse(
  rows: IssueListRecord[],
  extras: IssuePageExtras,
  pagination: IssuesPagination,
): IssueListingResponse {
  return {
    issues: rows.map((row) => issueListRow(row, extras.links.get(row.id), extras.counts.get(row.id), extras.labels.get(row.id), {
      parent: extras.parents.get(row.id) ?? null,
      subIssueCount: extras.subIssueCounts.get(row.id) ?? 0,
    }, extras.claims.get(row.id))),
    pagination: {
      page: pagination.page,
      perPage: pagination.perPage,
      total: pagination.total,
      totalPages: pagination.totalPages,
    },
  };
}

/**
 * The delete body.
 * @returns {IssueDeleteResponse} `{}`.
 */
export function issueDeleteResponse(): IssueDeleteResponse {
  return {};
}

/**
 * The bulk state body: every requested id in exactly one list, ids only (lowercased, in request order).
 * @param {IssueState} state - The target state, echoed.
 * @param {string[]} requested - The requested ids, lowercased, in request order.
 * @param {{ changed: Set<string>, unchanged: Set<string> }} outcomes - The ids found, split by whether this call flipped them.
 * @returns {BulkIssueStateResponse} `{ state, changed, unchanged, notFound }`.
 */
export function bulkStateResponse(
  state: IssueState,
  requested: string[],
  outcomes: { changed: Set<string>; unchanged: Set<string> },
): BulkIssueStateResponse {
  return {
    state,
    changed: requested.filter((id) => outcomes.changed.has(id)),
    unchanged: requested.filter((id) => outcomes.unchanged.has(id)),
    notFound: requested.filter((id) => !outcomes.changed.has(id) && !outcomes.unchanged.has(id)),
  };
}
