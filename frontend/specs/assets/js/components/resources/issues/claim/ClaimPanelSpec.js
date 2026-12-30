import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ClaimPanel, { buildClaimEffect } from '../../../../../../../assets/js/components/resources/issues/claim/ClaimPanel.jsx';
import ClaimPanelController from '../../../../../../../assets/js/components/resources/issues/claim/ClaimPanelController.js';
import ClaimPanelHelper from '../../../../../../../assets/js/components/resources/issues/claim/ClaimPanelHelper.jsx';
import { findButton } from '../../../../../../support/elementTree.js';
import { buildIssue, PROJECT_ID } from '../../../../../../support/issuesBuilders.js';
import { renderedOutput } from '../../../../../../support/renderedOutput.js';

describe('ClaimPanel', () => {
  const claim = { expiresAt: '2999-01-01T00:00:00.000Z' };
  const props = (issue) => ({
    projectId: PROJECT_ID, issue, onIssueChange: () => undefined, onNotFound: () => undefined,
  });
  const outputOf = (issue) => renderedOutput(React.createElement(ClaimPanel, props(issue)));

  it('shows the local expiry time and Release for an active claim', () => {
    const output = outputOf(buildIssue({ claim }));

    expect(output.contains(`Claimed until ${new Date(claim.expiresAt).toLocaleString()}`)).toBeTrue();
    expect(output.containsElement('button', 'Release')).toBeTrue();
  });

  it('renders nothing without an active claim', () => {
    expect(outputOf(buildIssue()).isEmpty()).toBeTrue();
    expect(outputOf(buildIssue({ claim: { expiresAt: '2000-01-01T00:00:00.000Z' } })).isEmpty()).toBeTrue();
  });

  it('releases through the controller', () => {
    let handlers;
    const issue = buildIssue({ claim });

    spyOn(ClaimPanelHelper, 'render').and.callFake((_state, given) => {
      handlers = given;
      return React.createElement('div');
    });
    spyOn(ClaimPanelController.prototype, 'release').and.resolveTo();
    renderToStaticMarkup(React.createElement(ClaimPanel, props(issue)));
    handlers.onRelease();

    expect(ClaimPanelController.prototype.release).toHaveBeenCalledOnceWith(PROJECT_ID, issue);
  });

  it('starts listening on mount and disposes on cleanup', () => {
    const controller = jasmine.createSpyObj('controller', ['start', 'dispose']);

    buildClaimEffect(controller)()();

    expect(controller.start).toHaveBeenCalledTimes(1);
    expect(controller.dispose).toHaveBeenCalledTimes(1);
  });

  it('reads the countdown on a disabled button', () => {
    const tree = ClaimPanelHelper.render({
      claim, busy: false, error: { message: 'slow' }, countdown: { active: true, label: 'Try again in 2 s' },
    }, { onRelease: () => undefined });

    expect(findButton(tree, 'Try again in 2 s').props.disabled).toBeTrue();
    expect(renderedOutput(tree).contains('slow')).toBeTrue();
  });
});
