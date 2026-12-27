/**
 * How a listing answer that is not a page ends an import
 * (`docs/agents/specs/next-workable-issue/import.md#execution`).
 */
import type { ImportFailureReason } from './issue-import-view.js';
import type { OpenIssuePageResult } from '../integrations/integrations-github.public.js';

/** A listing answer that is not a page. */
export type ListingFailure = Exclude<OpenIssuePageResult, { kind: 'ok' }>;

/** What the walk does next: try the next candidate, pause, or fail with a reason. */
export type ListingVerdict =
  | { kind: 'fallback' }
  | { kind: 'rate_limited'; resetAt: Date | null }
  | { kind: 'failed'; reason: ImportFailureReason };

/**
 * A refused credential falls back to the next candidate; `404`, `410` and `301` mean the
 * repository is unavailable; anything else unexpected means GitHub is.
 * @param {ListingFailure} result - The listing's answer.
 * @returns {ListingVerdict} The verdict.
 */
export function listingVerdict(result: ListingFailure): ListingVerdict {
  switch (result.kind) {
    case 'invalid_credentials':
    case 'forbidden':
    case 'integration_unusable':
      return { kind: 'fallback' };
    case 'rate_limited':
      return { kind: 'rate_limited', resetAt: result.resetAt };
    case 'not_found':
    case 'gone':
    case 'moved':
      return { kind: 'failed', reason: 'repository_unavailable' };
    default:
      return { kind: 'failed', reason: 'github_unavailable' };
  }
}
