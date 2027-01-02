/**
 * The typed inputs of the queue services (`docs/agents/specs/issue-queues/api.md`): plain values, no
 * DTO classes and no HTTP types. The controllers own validation.
 */

/** The entry listing's validated input. */
export interface ListQueueEntriesInput {
  /** 1-based page. */
  page: number;
  perPage: number;
}

/** The queue listing's validated input. */
export interface ListQueuesInput {
  /** 1-based page. */
  page: number;
  perPage: number;
  /** An issue's public id: every row then says whether its queue holds it. */
  issueId?: string;
}
