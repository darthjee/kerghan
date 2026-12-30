import ClaimPanel from '../../claim/ClaimPanel.jsx';
import IssueBody from '../../body/IssueBody.jsx';
import DependencyPanel from '../../dependencies/DependencyPanel.jsx';
import ParentPanel from '../../parent/ParentPanel.jsx';
import IssueLoadViewHelper from '../common/IssueLoadViewHelper.jsx';
import IssueActions from './IssueActions.jsx';
import IssueHeaderHelper from './IssueHeaderHelper.jsx';
import IssueLinkPanelSlotHelper from './IssueLinkPanelSlotHelper.jsx';

/**
 * Rendering helper of the issue page: composes the header, the claim, the link-panel slot, the
 * parent panel, the dependency panel, the body and the actions.
 */
const IssuePageHelper = {
  /**
   * Render the page for the current load state.
   *
   * @param {{projectId: string, project: (object|null), issue: (object|null), loadState:
   *   {loading: boolean, error: (string|null), notFound: (string|null)}}} state - Page state.
   * @param {{onRetry: Function, onIssueChange: Function, onNotFound: Function}} handlers -
   *   Event handlers.
   * @returns {React.ReactElement} The "not found" view, the load error with Retry, the loading
   *   message, or the issue.
   */
  render(state, handlers) {
    return IssueLoadViewHelper.render(state, handlers.onRetry, (project, issue) => (
      <div className="container mt-4">
        {IssueHeaderHelper.render(project, issue)}
        <ClaimPanel
          key={`claim-${issue.id}`}
          projectId={project.id}
          issue={issue}
          onIssueChange={handlers.onIssueChange}
          onNotFound={handlers.onNotFound}
        />
        {IssueLinkPanelSlotHelper.render(project, issue, handlers)}
        <ParentPanel
          key={`parent-${issue.id}`}
          projectId={project.id}
          issue={issue}
          onIssueChange={handlers.onIssueChange}
          onNotFound={handlers.onNotFound}
        />
        <DependencyPanel key={issue.id} projectId={project.id} issue={issue} onNotFound={handlers.onNotFound} />
        <IssueBody body={issue.body} />
        <IssueActions
          projectId={project.id}
          issue={issue}
          onIssueChange={handlers.onIssueChange}
          onNotFound={handlers.onNotFound}
        />
      </div>
    ));
  },
};

export default IssuePageHelper;
