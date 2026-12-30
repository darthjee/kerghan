import { isUuid } from '../../../../utils/ids/uuid.js';
import ProjectPaths from '../../projects/paths.js';
import IssueStateBadge from '../IssueStateBadge.jsx';
import DependencySyncBadge from './DependencySyncBadge.jsx';

/**
 * Render the other issue's title: a link to its page, or plain text when an id is not a uuid.
 *
 * @param {{id: string, title: string, projectId: string}} issue - The other issue.
 * @returns {React.ReactElement} The title, always as text (S1).
 */
function renderTitle(issue) {
  if (!isUuid(issue.projectId) || !isUuid(issue.id)) {
    return <span style={{ overflowWrap: 'anywhere' }}>{issue.title}</span>;
  }

  return (
    <a href={ProjectPaths.issue(issue.projectId, issue.id)} style={{ overflowWrap: 'anywhere' }}>
      {issue.title}
    </a>
  );
}

/**
 * One entry of a dependency list: the other issue's title, state and sync badges, and the
 * list's action, if any.
 *
 * @param {{dependency: {issue: object, syncState: string}, action: (React.ReactNode|undefined)}}
 *   props - The entry, and the row's action (only the "Blocked by" list has one).
 * @returns {React.ReactElement} The list item.
 */
export default function DependencyRow({ dependency, action = null }) {
  return (
    <li className="list-group-item d-flex flex-wrap align-items-center gap-2">
      {renderTitle(dependency.issue)}
      <IssueStateBadge state={dependency.issue.state} />
      <DependencySyncBadge syncState={dependency.syncState} />
      {action ? <span className="ms-auto">{action}</span> : null}
    </li>
  );
}
