import type { QueueListingResponse, QueueResponse } from '../../issue-queue-response.js';
import type { IssueQueuesService } from '../../issue-queues.service.js';
import type { ListQueuesInput } from '../../types/queues-api.types.js';

/** The `IssueQueuesService` methods the controller uses. */
export type IssueQueuesServiceSurface = Pick<IssueQueuesService, 'list' | 'create' | 'show' | 'rename' | 'delete'>;

/** One logged call. */
export interface FakeIssueQueuesCall {
  method: keyof IssueQueuesServiceSurface;
  userId: number;
  args: unknown[];
}

/** A queue object with every field set, for responses. */
export function sampleQueue(overrides: Partial<QueueResponse> = {}): QueueResponse {
  return {
    id: '3f2a0000-0000-4000-8000-0000000000e1',
    name: 'Release 2',
    entryCount: 1,
    createdAt: '2026-11-17T12:00:00.000Z',
    updatedAt: '2026-11-17T12:00:00.000Z',
    ...overrides,
  };
}

/**
 * A recording stand-in for `IssueQueuesService` in the HTTP-layer specs: every method answers a
 * canned result, or throws the error set with `failWith`, and logs its call (`calls`).
 */
export class FakeIssueQueuesService implements IssueQueuesServiceSurface {
  readonly calls: FakeIssueQueuesCall[] = [];
  queue: QueueResponse = sampleQueue();
  listing: QueueListingResponse = { queues: [sampleQueue()], pagination: { page: 1, perPage: 50, total: 1, totalPages: 1 } };
  #failure: { method: keyof IssueQueuesServiceSurface; error: Error } | null = null;

  /** Makes the next call of `method` throw `error`. */
  failWith(method: keyof IssueQueuesServiceSurface, error: Error): this {
    this.#failure = { method, error };

    return this;
  }

  async list(userId: number, input: ListQueuesInput): Promise<QueueListingResponse> {
    this.#record('list', userId, input);

    return this.listing;
  }

  async create(userId: number, name: string): Promise<QueueResponse> {
    this.#record('create', userId, name);

    return this.queue;
  }

  async show(userId: number, queueUuid: string): Promise<QueueResponse> {
    this.#record('show', userId, queueUuid);

    return this.queue;
  }

  async rename(userId: number, queueUuid: string, name: string): Promise<QueueResponse> {
    this.#record('rename', userId, queueUuid, name);

    return this.queue;
  }

  async delete(userId: number, queueUuid: string): Promise<Record<string, never>> {
    this.#record('delete', userId, queueUuid);

    return {};
  }

  #record(method: keyof IssueQueuesServiceSurface, userId: number, ...args: unknown[]): void {
    this.calls.push({ method, userId, args });

    if (this.#failure?.method === method) {
      const { error } = this.#failure;

      this.#failure = null;
      throw error;
    }
  }
}
