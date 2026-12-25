import type { IssueDependenciesService } from '../../issue-dependencies.service.js';
import type {
  BlockedByAddInput,
  BlockedByListResponse,
  BlockedByRemoveInput,
  BlockedByWriteResponse,
  BlockingListResponse,
  IssueDependencyEntry,
} from '../../types/issues-api.types.js';

/** The `IssueDependenciesService` methods the controller uses. */
export type IssueDependenciesServiceSurface = Pick<IssueDependenciesService, 'listBlockedBy' | 'listBlocking' | 'add' | 'remove'>;

/** One logged call. */
export interface FakeIssueDependenciesCall {
  method: keyof IssueDependenciesServiceSurface;
  userId: number;
  args: unknown[];
}

/** A dependency entry with every field set, for responses. */
export function sampleDependencyEntry(overrides: Partial<IssueDependencyEntry> = {}): IssueDependencyEntry {
  return {
    issue: { id: '3f2a0000-0000-4000-8000-0000000000e2', title: 'Blocking issue', state: 'open', projectId: '3f2a0000-0000-4000-8000-0000000000c9' },
    createdAt: '2026-11-17T12:00:00.000Z',
    syncState: 'local',
    syncFailedReason: null,
    ...overrides,
  };
}

/**
 * A recording stand-in for `IssueDependenciesService` in the HTTP-layer specs (the real one runs
 * MySQL): every method answers a canned result, or throws the error set with `failWith`, and logs
 * its call (`calls`), so a spec sees exactly what the controller validated and passed on.
 */
export class FakeIssueDependenciesService implements IssueDependenciesServiceSurface {
  readonly calls: FakeIssueDependenciesCall[] = [];
  blockedBy: BlockedByListResponse = { blockedBy: [sampleDependencyEntry()] };
  blocking: BlockingListResponse = { blocking: [sampleDependencyEntry()] };
  write: BlockedByWriteResponse = { blockedBy: [sampleDependencyEntry()], blockedByCount: 1 };
  #failure: { method: keyof IssueDependenciesServiceSurface; error: Error } | null = null;

  /** Makes the next call of `method` throw `error`. */
  failWith(method: keyof IssueDependenciesServiceSurface, error: Error): this {
    this.#failure = { method, error };

    return this;
  }

  callsOf(method: keyof IssueDependenciesServiceSurface): FakeIssueDependenciesCall[] {
    return this.calls.filter((call) => call.method === method);
  }

  async listBlockedBy(userId: number, projectUuid: string, issueUuid: string): Promise<BlockedByListResponse> {
    this.#record('listBlockedBy', userId, projectUuid, issueUuid);

    return this.blockedBy;
  }

  async listBlocking(userId: number, projectUuid: string, issueUuid: string): Promise<BlockingListResponse> {
    this.#record('listBlocking', userId, projectUuid, issueUuid);

    return this.blocking;
  }

  async add(userId: number, projectUuid: string, issueUuid: string, input: BlockedByAddInput): Promise<BlockedByWriteResponse> {
    this.#record('add', userId, projectUuid, issueUuid, input);

    return this.write;
  }

  async remove(userId: number, projectUuid: string, issueUuid: string, input: BlockedByRemoveInput): Promise<BlockedByWriteResponse> {
    this.#record('remove', userId, projectUuid, issueUuid, input);

    return this.write;
  }

  #record(method: keyof IssueDependenciesServiceSurface, userId: number, ...args: unknown[]): void {
    this.calls.push({ method, userId, args });

    if (this.#failure?.method === method) {
      const { error } = this.#failure;

      this.#failure = null;
      throw error;
    }
  }
}
