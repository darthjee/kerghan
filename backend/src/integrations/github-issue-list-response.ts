/**
 * The pure parsing half of the open-issue listing. Internal to the Integrations module.
 */
import type { GithubOpenIssue } from './github/github-issue-results.js';
import { parseIssue } from './github-issue-response.js';
import { asObject } from './github-repo-response.js';

/**
 * Parses a listing page. An entry that cannot be parsed (an over-long title or body, say) is
 * dropped and only counted, so one bad issue never blocks the others.
 * @param {string | null} body - The body text, or `null` when over the cap.
 * @returns {{ issues: GithubOpenIssue[], ignored: number } | null} The page, or `null` when the body
 *   is over the cap, unparseable or not an array.
 */
export function parseOpenIssuePage(body: string | null): { issues: GithubOpenIssue[]; ignored: number } | null {
  const entries = parseArray(body);

  if (entries === null) {
    return null;
  }

  const issues: GithubOpenIssue[] = [];

  for (const entry of entries) {
    const issue = parseIssue(entry);

    if (issue !== null) {
      issues.push({ ...issue, needsReconcile: hasRelationHint(asObject(entry)) });
    }
  }

  return { issues, ignored: entries.length - issues.length };
}

/**
 * Whether an entry hints at a parent or a blocker. GitHub leaves `parent_issue_url` out of an issue
 * without a parent, so it is the blocker summary whose absence means "cannot tell".
 * @param {Record<string, unknown>} entry - The raw entry.
 * @returns {boolean} Whether to reconcile the link.
 */
function hasRelationHint(entry: Record<string, unknown>): boolean {
  if (typeof entry.parent_issue_url === 'string') {
    return true;
  }

  const { blocked_by: blockedBy, total_blocked_by: totalBlockedBy } = asObject(entry.issue_dependencies_summary);

  if (typeof blockedBy !== 'number' && typeof totalBlockedBy !== 'number') {
    return true;
  }

  return Number(blockedBy) > 0 || Number(totalBlockedBy) > 0;
}

/**
 * @param {string | null} body - The body text.
 * @returns {unknown[] | null} The array, or `null`.
 */
function parseArray(body: string | null): unknown[] | null {
  try {
    const parsed: unknown = body === null ? null : JSON.parse(body);

    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
