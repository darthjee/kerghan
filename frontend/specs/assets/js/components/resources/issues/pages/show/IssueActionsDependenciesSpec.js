import { readFileSync } from 'node:fs';
import IssueActionsHelper from '../../../../../../../../assets/js/components/resources/issues/pages/show/IssueActionsHelper.jsx';
import { buildIssue, buildLink, PROJECT_ID } from '../../../../../../../support/issuesBuilders.js';
import { renderedOutput } from '../../../../../../../support/renderedOutput.js';
import { findButton } from '../../../../../../../support/elementTree.js';

const SHOW_DIRECTORY = '../../../../../../../../assets/js/components/resources/issues/pages/show/';
const ACTION_FILES = ['IssueActions.jsx', 'IssueActionsController.js', 'IssueActionsHelper.jsx'];

describe('Issue actions and dependencies', () => {
  const handlers = {
    onToggle: () => undefined, onOpenDelete: () => undefined, onDelete: () => undefined, onCancel: () => undefined,
  };
  const treeOf = (issue) => IssueActionsHelper.render({
    projectId: PROJECT_ID, issue, busy: false, error: null, confirming: false, countdown: { active: false, label: null },
  }, handlers);

  [['open', 'Close issue'], ['closed', 'Reopen issue']].forEach(([state, label]) => {
    it(`leaves ${label} and Delete enabled and unwarned on a blocked and blocking issue`, () => {
      const issue = buildIssue({ state, blockedByCount: 2, blockingCount: 3 });
      const tree = treeOf(issue);
      const output = renderedOutput(tree);

      expect(findButton(tree, label).props.disabled).toBeFalse();
      expect(findButton(tree, 'Delete').props.disabled).toBeFalse();
      expect(output.contains('alert')).toBeFalse();
      expect(output.contains('lock')).toBeFalse();
    });
  });

  it('keeps Delete disabled only by the link', () => {
    const tree = treeOf(buildIssue({ link: buildLink(), blockedByCount: 1 }));

    expect(findButton(tree, 'Delete').props.disabled).toBeTrue();
  });

  it('reads no dependency data in the action files', () => {
    ACTION_FILES.forEach((file) => {
      const source = readFileSync(new URL(`${SHOW_DIRECTORY}${file}`, import.meta.url), 'utf8');

      expect(/depend|blockedBy|blocking/i.test(source)).toBeFalse();
    });
  });
});
