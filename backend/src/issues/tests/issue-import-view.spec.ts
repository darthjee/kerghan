import type { IssueImport } from '../entities/issue-import.entity.js';
import { IMPORT_LEASE_MS, importView, isRunning } from '../issue-import-view.js';

const NOW = new Date('2026-06-01T12:00:00Z');

const row = (values: Partial<IssueImport> = {}): IssueImport => ({
  id: 1, projectId: 2, state: 'running', imported: 3, skipped: 4, capReached: false, failureReason: null, retryAt: null,
  startedAt: NOW, finishedAt: null, heartbeatAt: NOW, claimedAt: null, ...values,
});

describe('importView', () => {
  it('reads a run within its lease as running', () => {
    const now = new Date(NOW.getTime() + IMPORT_LEASE_MS);

    expect(isRunning(row(), now)).toBe(true);
    expect(importView(row(), now)).toEqual({
      state: 'running', imported: 3, skipped: 4, capReached: false, failureReason: null, retryAt: null,
      startedAt: NOW.toISOString(), finishedAt: null,
    });
  });

  it('reads a run past its lease as failed / interrupted, with no finishedAt', () => {
    const now = new Date(NOW.getTime() + IMPORT_LEASE_MS + 1000);

    expect(isRunning(row(), now)).toBe(false);
    expect(importView(row(), now)).toMatchObject({ state: 'failed', failureReason: 'interrupted', finishedAt: null });
  });

  it('reads an ended run as stored, whatever its heartbeat', () => {
    const ended = row({ state: 'failed', failureReason: 'rate_limited', retryAt: NOW, finishedAt: NOW, capReached: true });

    expect(importView(ended, new Date(NOW.getTime() + 2 * IMPORT_LEASE_MS))).toMatchObject({
      state: 'failed', failureReason: 'rate_limited', retryAt: NOW.toISOString(), finishedAt: NOW.toISOString(), capReached: true,
    });
  });
});
