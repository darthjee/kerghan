import { normalizeBody } from './dto/issue-fields.js';
import type { Issue } from './entities/issue.entity.js';
import type { IssueChanges } from './issue-store.js';
import type { EditIssueInput } from './types/issues-api.types.js';

/**
 * The fields of an edit that differ from the stored ones; an absent field is ignored.
 * @param {Issue} issue - The stored issue.
 * @param {EditIssueInput} input - The validated input.
 * @returns {IssueChanges | null} The changes, or `null` when there is nothing to write.
 */
export function changesOf(issue: Issue, input: EditIssueInput): IssueChanges | null {
  const changes: IssueChanges = {};

  if (input.title !== undefined && input.title !== issue.title) changes.title = input.title;
  if (input.body !== undefined && normalizeBody(input.body) !== issue.body) changes.body = normalizeBody(input.body);
  if (input.state !== undefined && input.state !== issue.state) changes.state = input.state;

  return Object.keys(changes).length === 0 ? null : changes;
}
