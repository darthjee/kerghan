import type { Integration } from './entities/integration.entity.js';
import type { IntegrationRef, IssuesWriteCapability } from './github/github-repo-results.js';
import type { IntegrationProvider, IntegrationStatus, IntegrationTestResult, IntegrationType } from './integration-enums.js';
import type { IntegrationView } from './types/integration-type-strategy.js';

/**
 * The public shape of an integration (see
 * `docs/agents/backend/routes/integrations.md#integration-response`). Built from
 * an explicit allowlist: never the internal id, the owner, or any `secret_*`.
 */
export interface IntegrationResponse {
  id: string;
  provider: string;
  type: string;
  label: string;
  status: IntegrationStatus;
  statusReason: string | null;
  secretHint: string | null;
  githubLogin: string;
  metadata: Record<string, unknown>;
  expiresAt: string | null;
  lastTestedAt: string | null;
  nextTestAt: string | null;
  lastTestResult: IntegrationTestResult | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/**
 * The status reported to the owner:
 * - `undecryptable` when the row's key id matches no configured key (current or previous);
 * - `expired` when the stored status is `active` and `expiresAt` is past;
 * - otherwise the stored status.
 * @param {Integration} row - The stored row.
 * @param {boolean} keyIsDecryptable - Whether the row's key id matches a configured key (current or previous).
 * @param {Date} now - The current time.
 * @returns {IntegrationStatus} The reported status.
 */
export function reportedStatus(row: Integration, keyIsDecryptable: boolean, now: Date): IntegrationStatus {
  if (!keyIsDecryptable) {
    return 'undecryptable';
  }

  if (row.status === 'active' && row.expiresAt !== null && row.expiresAt < now) {
    return 'expired';
  }

  return row.status;
}

/**
 * Serialises a row for the owner, without decrypting anything.
 * @param {Integration} row - The stored row.
 * @param {boolean} keyIsDecryptable - Whether the row's key id matches a configured key (current or previous).
 * @param {Date | null} nextTestAt - When the test-connection cooldown ends (`null` if never tested).
 * @param {Date} [now] - The current time.
 * @returns {IntegrationResponse} The response body.
 */
export function toIntegrationResponse(
  row: Integration,
  keyIsDecryptable: boolean,
  nextTestAt: Date | null,
  now: Date = new Date(),
): IntegrationResponse {
  const status = reportedStatus(row, keyIsDecryptable, now);

  return {
    id: row.uuid,
    provider: row.provider,
    type: row.type,
    label: row.label,
    status,
    statusReason: status === 'invalid' ? row.statusReason : null,
    secretHint: status === 'undecryptable' ? null : row.secretHint,
    githubLogin: row.githubLogin,
    metadata: row.metadata,
    expiresAt: isoOrNull(row.expiresAt),
    lastTestedAt: isoOrNull(row.lastTestedAt),
    nextTestAt: isoOrNull(nextTestAt),
    lastTestResult: row.lastTestResult,
    createdAt: isoOrNull(row.createdAt),
    updatedAt: isoOrNull(row.updatedAt),
  };
}

/**
 * Builds the safe, non-secret view a strategy may read.
 * @param {Integration} row - The stored row.
 * @returns {IntegrationView} The view.
 */
export function toIntegrationView(row: Integration): IntegrationView {
  return {
    uuid: row.uuid,
    type: row.type,
    status: row.status,
    statusReason: row.statusReason,
    githubLogin: row.githubLogin,
    expiresAt: row.expiresAt,
    metadata: row.metadata,
  };
}

/**
 * Formats a date as ISO-8601.
 * @param {Date | null | undefined} date - The date.
 * @returns {string | null} The ISO string, or `null`.
 */
function isoOrNull(date: Date | null | undefined): string | null {
  return date ? new Date(date).toISOString() : null;
}

/**
 * The allowlisted cross-module reference of an integration row (never a
 * secret field), as `IntegrationsGithubService` lists it.
 * @param {Integration} row - The row.
 * @returns {IntegrationRef} `{ id, uuid, label, type, provider, issuesWrite }`.
 */
export function integrationRef(row: Integration): IntegrationRef {
  return {
    id: row.id,
    uuid: row.uuid,
    label: row.label,
    type: row.type as IntegrationType,
    provider: row.provider as IntegrationProvider,
    issuesWrite: issuesWriteOf(row),
  };
}

/**
 * The known write capability of an integration, for ordering issue candidates: an OAuth app and a
 * classic PAT are `writable`; a fine-grained PAT is `unknown`; a GitHub App is `writable` when its
 * recorded installation permissions have `issues: write` and `read_only` otherwise.
 * @param {Integration} row - The row.
 * @returns {IssuesWriteCapability} The capability.
 */
function issuesWriteOf(row: Integration): IssuesWriteCapability {
  const metadata = (row.metadata ?? {}) as { tokenKind?: unknown; permissions?: { issues?: unknown } | null };

  switch (row.type) {
    case 'pat':
      return metadata.tokenKind === 'classic' ? 'writable' : 'unknown';
    case 'github_app':
      return metadata.permissions?.issues === 'write' ? 'writable' : 'read_only';
    default:
      return 'writable';
  }
}
