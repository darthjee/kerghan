import type { ImportView } from '../../issue-import-view.js';
import type { IssueImportsService } from '../../issue-imports.service.js';
import type { ImportResponse, ImportStatusResponse, TriggerResult } from '../../types/issues-api.types.js';

/** The `IssueImportsService` methods the controller uses. */
export type IssueImportsServiceSurface = Pick<IssueImportsService, 'start' | 'status'>;

/** One logged call. */
export interface FakeIssueImportsCall {
  method: keyof IssueImportsServiceSurface;
  userId: number;
  args: unknown[];
}

/** A running import, as the routes answer it. */
export function sampleImport(): ImportView {
  return {
    state: 'running', imported: 0, skipped: 0, capReached: false, failureReason: null, retryAt: null,
    startedAt: '2026-06-01T12:00:00.000Z', finishedAt: null,
  };
}

/**
 * A recording stand-in for `IssueImportsService` in the HTTP-layer specs: each method answers a
 * canned result, or throws the error set with `failWith`, and logs its call.
 */
export class FakeIssueImportsService implements IssueImportsServiceSurface {
  readonly calls: FakeIssueImportsCall[] = [];
  /** The status `start` answers (`202` started, `200` already running). */
  startStatus = 202;
  /** What `status` answers. */
  current: ImportView | null = sampleImport();
  #failure: { method: keyof IssueImportsServiceSurface; error: Error } | null = null;

  /** Makes the next call of `method` throw `error`. */
  failWith(method: keyof IssueImportsServiceSurface, error: Error): this {
    this.#failure = { method, error };

    return this;
  }

  async start(userId: number, projectUuid: string): Promise<TriggerResult<ImportResponse>> {
    this.#record('start', userId, projectUuid);

    return { status: this.startStatus, body: { import: sampleImport() } };
  }

  async status(userId: number, projectUuid: string): Promise<ImportStatusResponse> {
    this.#record('status', userId, projectUuid);

    return { import: this.current };
  }

  #record(method: keyof IssueImportsServiceSurface, userId: number, ...args: unknown[]): void {
    this.calls.push({ method, userId, args });

    if (this.#failure?.method === method) {
      const { error } = this.#failure;

      this.#failure = null;
      throw error;
    }
  }
}
