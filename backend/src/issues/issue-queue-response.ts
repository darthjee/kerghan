import type { IssueQueue } from './entities/issue-queue.entity.js';
import type { IssueListRowResponse, IssuesPagination } from './issue-response.js';

/**
 * The wire shapes of the queue routes (`docs/agents/specs/issue-queues/api.md#objects`). These pure
 * functions are the only path from a queue row to a response: every field is copied explicitly
 * (never spread), so no internal field (`id`, `user_id`, `queue_id`, `issue_id`) can leak.
 */

/** The queue object. */
export interface QueueResponse {
  id: string;
  name: string;
  entryCount: number;
  createdAt: string;
  updatedAt: string;
  /** Only on a listing asked for an `issueId`. */
  contains?: boolean;
}

/** The entry object. */
export interface QueueEntryResponse {
  position: number;
  projectId: string;
  projectName: string;
  issue: IssueListRowResponse;
}

/** The queue listing body. */
export interface QueueListingResponse {
  queues: QueueResponse[];
  pagination: IssuesPagination;
}

/** The entry listing body. */
export interface QueueEntryListingResponse {
  entries: QueueEntryResponse[];
  pagination: IssuesPagination;
}

/** The whole membership, or the order a reorder stored. */
export interface QueueIssueIdsResponse {
  issueIds: string[];
}

/**
 * @param {IssueQueue} queue - The queue row.
 * @param {number} entryCount - How many entries it holds.
 * @param {boolean} [contains] - Whether it holds the asked issue; omitted when none was asked.
 * @returns {QueueResponse} The wire shape (`id` is the uuid).
 */
export function queueResponse(queue: IssueQueue, entryCount: number, contains?: boolean): QueueResponse {
  return {
    id: queue.uuid,
    name: queue.name,
    entryCount,
    createdAt: queue.createdAt.toISOString(),
    updatedAt: queue.updatedAt.toISOString(),
    ...(contains === undefined ? {} : { contains }),
  };
}

/**
 * @param {number} position - The stored 1-based position.
 * @param {{ uuid: string, name: string }} project - The public id and name of the issue's project.
 * @param {IssueListRowResponse} issue - The issue's listing row.
 * @returns {QueueEntryResponse} The wire shape.
 */
export function queueEntryResponse(
  position: number,
  project: { uuid: string; name: string },
  issue: IssueListRowResponse,
): QueueEntryResponse {
  return { position, projectId: project.uuid, projectName: project.name, issue };
}

/**
 * @param {QueueResponse[]} queues - The page's queues, in order.
 * @param {IssuesPagination} pagination - The page and the totals.
 * @returns {QueueListingResponse} `{ queues, pagination }`.
 */
export function queueListingResponse(queues: QueueResponse[], pagination: IssuesPagination): QueueListingResponse {
  return { queues, pagination };
}

/**
 * @param {QueueEntryResponse[]} entries - The page's entries, in order.
 * @param {IssuesPagination} pagination - The page and the totals.
 * @returns {QueueEntryListingResponse} `{ entries, pagination }`.
 */
export function queueEntryListingResponse(entries: QueueEntryResponse[], pagination: IssuesPagination): QueueEntryListingResponse {
  return { entries, pagination };
}

/**
 * @param {string[]} issueIds - The issues' public ids, in queue order.
 * @returns {QueueIssueIdsResponse} `{ issueIds }`.
 */
export function queueIssueIdsResponse(issueIds: string[]): QueueIssueIdsResponse {
  return { issueIds: [...issueIds] };
}
