import type { IssueQueueEntriesService } from '../../issue-queue-entries.service.js';
import type { QueueEntryListingResponse, QueueEntryResponse, QueueIssueIdsResponse } from '../../issue-queue-response.js';
import type { ListQueueEntriesInput } from '../../types/queues-api.types.js';

/** The `IssueQueueEntriesService` methods the controller uses. */
export type IssueQueueEntriesServiceSurface = Pick<IssueQueueEntriesService, 'list' | 'ids' | 'add' | 'remove' | 'reorder'>;

/** One logged call. */
export interface FakeIssueQueueEntriesCall {
  method: keyof IssueQueueEntriesServiceSurface;
  userId: number;
  args: unknown[];
}

/** An entry object with every field set, for responses. */
export function sampleQueueEntry(): QueueEntryResponse {
  return {
    position: 1,
    projectId: '3f2a0000-0000-4000-8000-0000000000c9',
    projectName: 'Website',
    issue: {
      id: '3f2a0000-0000-4000-8000-0000000000d1',
      title: 'Fix it',
      state: 'open',
      createdAt: '2026-11-17T12:00:00.000Z',
      updatedAt: '2026-11-17T12:00:00.000Z',
      link: null,
      blockedByCount: 0,
      blockingCount: 0,
      labels: [],
      parent: null,
      subIssueCount: 0,
      claim: null,
    },
  };
}

/**
 * A recording stand-in for `IssueQueueEntriesService` in the HTTP-layer specs: every method answers
 * a canned result, or throws the error set with `failWith`, and logs its call (`calls`).
 */
export class FakeIssueQueueEntriesService implements IssueQueueEntriesServiceSurface {
  readonly calls: FakeIssueQueueEntriesCall[] = [];
  #failure: { method: keyof IssueQueueEntriesServiceSurface; error: Error } | null = null;

  /** Makes the next call of `method` throw `error`. */
  failWith(method: keyof IssueQueueEntriesServiceSurface, error: Error): this {
    this.#failure = { method, error };

    return this;
  }

  async list(userId: number, queueUuid: string, input: ListQueueEntriesInput): Promise<QueueEntryListingResponse> {
    this.#record('list', userId, queueUuid, input);

    return { entries: [sampleQueueEntry()], pagination: { page: 1, perPage: 50, total: 1, totalPages: 1 } };
  }

  async ids(userId: number, queueUuid: string): Promise<QueueIssueIdsResponse> {
    this.#record('ids', userId, queueUuid);

    return { issueIds: [] };
  }

  async add(userId: number, queueUuid: string, issueUuid: string): Promise<QueueEntryResponse> {
    this.#record('add', userId, queueUuid, issueUuid);

    return sampleQueueEntry();
  }

  async remove(userId: number, queueUuid: string, issueUuid: string): Promise<Record<string, never>> {
    this.#record('remove', userId, queueUuid, issueUuid);

    return {};
  }

  async reorder(userId: number, queueUuid: string, issueUuids: string[]): Promise<QueueIssueIdsResponse> {
    this.#record('reorder', userId, queueUuid, issueUuids);

    return { issueIds: issueUuids };
  }

  #record(method: keyof IssueQueueEntriesServiceSurface, userId: number, ...args: unknown[]): void {
    this.calls.push({ method, userId, args });

    if (this.#failure?.method === method) {
      const { error } = this.#failure;

      this.#failure = null;
      throw error;
    }
  }
}
