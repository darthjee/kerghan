import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ParentPanel, { buildParentLoadEffect } from '../../../../../../../assets/js/components/resources/issues/parent/ParentPanel.jsx';
import ParentPanelController from '../../../../../../../assets/js/components/resources/issues/parent/ParentPanelController.js';
import ParentPanelHelper from '../../../../../../../assets/js/components/resources/issues/parent/ParentPanelHelper.jsx';
import ProjectErrorMessages from '../../../../../../../assets/js/components/resources/projects/errors/errorMessages.js';
import { buildIssue, ISSUE_ID, PROJECT_ID } from '../../../../../../support/issuesBuilders.js';
import { OTHER_ISSUE_ID } from '../../../../../../support/dependenciesBuilders.js';

describe('ParentPanel', () => {
  let captured;
  const issue = buildIssue();

  beforeEach(() => {
    spyOn(ParentPanelHelper, 'render').and.callFake((state, handlers) => {
      captured = { state, handlers };
      return React.createElement('div');
    });
    renderToStaticMarkup(React.createElement(ParentPanel, {
      projectId: PROJECT_ID, issue, onIssueChange: () => undefined, onNotFound: () => undefined,
    }));
  });

  it('starts loading, idle and with the picker closed', () => {
    expect(captured.state).toEqual(jasmine.objectContaining({
      issue, subIssues: null, loadError: null, busy: false, error: null, adding: false,
    }));
    expect(captured.state.countdown.active).toBeFalse();
  });

  it('runs Retry, Remove and a pick through the controller', () => {
    spyOn(ParentPanelController.prototype, 'load').and.resolveTo();
    spyOn(ParentPanelController.prototype, 'remove').and.resolveTo();
    spyOn(ParentPanelController.prototype, 'set').and.resolveTo();

    captured.handlers.onRetry();
    captured.handlers.onRemove();
    captured.handlers.onPick({ id: OTHER_ISSUE_ID });

    expect(ParentPanelController.prototype.load).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID);
    expect(ParentPanelController.prototype.remove).toHaveBeenCalledOnceWith(PROJECT_ID, issue);
    expect(ParentPanelController.prototype.set).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID, OTHER_ISSUE_ID);
    expect(captured.handlers.describePickError).toBe(ProjectErrorMessages.describe);
  });

  it('loads on mount and disposes on cleanup', () => {
    const controller = jasmine.createSpyObj('controller', ['dispose']);
    const load = jasmine.createSpy('load');
    const cleanup = buildParentLoadEffect(controller, load)();

    expect(load).toHaveBeenCalledTimes(1);
    cleanup();
    expect(controller.dispose).toHaveBeenCalledTimes(1);
  });
});
