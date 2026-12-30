/**
 * The `import` object of the responses, built from the stored state
 * (`docs/agents/backend/routes/issues/github-link.md#bulk-import`).
 */
import type { ImportState, IssueImport } from './entities/issue-import.entity.js';

/** A `running` run whose heartbeat is older than this was interrupted. */
export const IMPORT_LEASE_MS = 5 * 60 * 1000;

/** Why a run failed. */
export type ImportFailureReason =
  | 'rate_limited'
  | 'credential_unusable'
  | 'github_unavailable'
  | 'repository_unavailable'
  | 'repository_changed'
  | 'interrupted';

/** The `import` object. */
export interface ImportView {
  state: ImportState;
  imported: number;
  skipped: number;
  capReached: boolean;
  failureReason: ImportFailureReason | null;
  retryAt: string | null;
  startedAt: string;
  finishedAt: string | null;
}

/**
 * Whether a run is still going: stored `running`, with a heartbeat within the lease.
 * @param {IssueImport} row - The stored state.
 * @param {Date} now - The current instant.
 * @returns {boolean} Whether no new run may start.
 */
export function isRunning(row: IssueImport, now: Date): boolean {
  return row.state === 'running' && now.getTime() - row.heartbeatAt.getTime() <= IMPORT_LEASE_MS;
}

/**
 * The wire shape of the state. A `running` row past its lease reads as `failed` / `interrupted`,
 * with no `finishedAt`; nothing is written.
 * @param {IssueImport} row - The stored state.
 * @param {Date} now - The current instant.
 * @returns {ImportView} The `import` object.
 */
export function importView(row: IssueImport, now: Date): ImportView {
  const stale = row.state === 'running' && !isRunning(row, now);

  return {
    state: stale ? 'failed' : row.state,
    imported: row.imported,
    skipped: row.skipped,
    capReached: Boolean(row.capReached),
    failureReason: stale ? 'interrupted' : row.failureReason as ImportFailureReason | null,
    retryAt: row.retryAt?.toISOString() ?? null,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}
