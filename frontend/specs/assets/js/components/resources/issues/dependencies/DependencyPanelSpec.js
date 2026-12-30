import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DependencyPanel, { buildDependencyLoadEffect } from '../../../../../../../assets/js/components/resources/issues/dependencies/DependencyPanel.jsx';
import DependencyPanelController from '../../../../../../../assets/js/components/resources/issues/dependencies/DependencyPanelController.js';
import DependencyPanelHelper from '../../../../../../../assets/js/components/resources/issues/dependencies/DependencyPanelHelper.jsx';
import describeAddError from '../../../../../../../assets/js/components/resources/issues/dependencies/describeAddError.js';
import { buildIssue, ISSUE_ID, PROJECT_ID } from '../../../../../../support/issuesBuilders.js';
import { OTHER_ISSUE_ID } from '../../../../../../support/dependenciesBuilders.js';

describe('DependencyPanel', () => {
  let captured;

  beforeEach(() => {
    spyOn(DependencyPanelHelper, 'render').and.callFake((state, handlers) => {
      captured = { state, handlers };
      return React.createElement('div');
    });
    renderToStaticMarkup(React.createElement(DependencyPanel, {
      projectId: PROJECT_ID, issue: buildIssue(), onNotFound: () => undefined,
    }));
  });

  it('starts loading and idle', () => {
    expect(captured.state.lists).toBeNull();
    expect(captured.state.loadError).toBeNull();
    expect(captured.state.busy).toBeFalse();
    expect(captured.state.error).toBeNull();
    expect(captured.state.countdown.active).toBeFalse();
  });

  it('runs Retry and Remove through the controller', () => {
    spyOn(DependencyPanelController.prototype, 'load').and.resolveTo();
    spyOn(DependencyPanelController.prototype, 'remove').and.resolveTo();

    captured.handlers.onRetry();
    captured.handlers.onRemove(OTHER_ISSUE_ID);

    expect(DependencyPanelController.prototype.load).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID);
    expect(DependencyPanelController.prototype.remove).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID, OTHER_ISSUE_ID);
  });

  it('adds the picked issue through the controller, with the dependency error mapping', () => {
    spyOn(DependencyPanelController.prototype, 'add').and.resolveTo();

    captured.handlers.onPick({ id: OTHER_ISSUE_ID });

    expect(DependencyPanelController.prototype.add).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID, OTHER_ISSUE_ID);
    expect(captured.handlers.describePickError).toBe(describeAddError);
    expect(captured.state.adding).toBeFalse();
    expect(captured.state.issueId).toBe(ISSUE_ID);
  });

  it('loads on mount and disposes on cleanup', () => {
    const controller = jasmine.createSpyObj('controller', ['dispose']);
    const load = jasmine.createSpy('load');
    const cleanup = buildDependencyLoadEffect(controller, load)();

    expect(load).toHaveBeenCalledTimes(1);
    cleanup();

    expect(controller.dispose).toHaveBeenCalledTimes(1);
  });
});
