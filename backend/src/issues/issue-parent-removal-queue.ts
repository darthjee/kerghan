import { Injectable } from '@nestjs/common';
import { IssueDependencyRemovalQueue } from './issue-dependency-removal-queue.js';

/**
 * The in-memory, best-effort queue of parent removals still owed a `DELETE` on GitHub
 * (`docs/agents/specs/next-workable-issue/sub-issues.md#push`). It behaves exactly as the
 * dependency removal queue does, keyed by the **child** issue and holding its former parents.
 */
@Injectable()
export class IssueParentRemovalQueue extends IssueDependencyRemovalQueue {}
