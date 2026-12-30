import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ProjectHeader, { buildImportLoadEffect } from '../../../../../../../../assets/js/components/resources/projects/pages/show/ProjectHeader.jsx';
import ProjectHeaderHelper from '../../../../../../../../assets/js/components/resources/projects/pages/show/ProjectHeaderHelper.jsx';
import ProjectImportController from '../../../../../../../../assets/js/components/resources/projects/pages/show/ProjectImportController.js';
import ProjectRefreshController from '../../../../../../../../assets/js/components/resources/projects/pages/show/ProjectRefreshController.js';
import { buildProject } from '../../../../../../../support/issuesBuilders.js';

describe('ProjectHeader', () => {
  let captured;
  const project = buildProject();
  const onImport = () => undefined;

  beforeEach(() => {
    spyOn(ProjectHeaderHelper, 'render').and.callFake((state, handlers) => {
      captured = { state, handlers };
      return React.createElement('div');
    });
    renderToStaticMarkup(React.createElement(ProjectHeader, {
      project, onImport, onReloadList: () => undefined, onReloadProject: () => undefined,
    }));
  });

  it('starts idle: not refreshing or importing, no notice, no error, no countdown', () => {
    const idle = { active: false, secondsLeft: 0, label: null };

    expect(captured.state).toEqual({
      project,
      refreshing: false,
      notice: null,
      error: null,
      countdown: idle,
      run: null,
      starting: false,
      importError: null,
      importCountdown: idle,
    });
  });

  it('starts the bulk import through its controller', () => {
    spyOn(ProjectImportController.prototype, 'start').and.resolveTo();

    captured.handlers.onImportOpen();

    expect(ProjectImportController.prototype.start).toHaveBeenCalledOnceWith(project.id);
  });

  it('reads the import status on mount and disposes on cleanup', () => {
    const importer = jasmine.createSpyObj('importer', ['load', 'dispose']);
    const cleanup = buildImportLoadEffect(importer, project.id, true)();

    expect(importer.load).toHaveBeenCalledOnceWith(project.id, true);
    cleanup();
    expect(importer.dispose).toHaveBeenCalledTimes(1);
  });

  it('hands the import callback on and refreshes through the controller', () => {
    spyOn(ProjectRefreshController.prototype, 'refresh').and.resolveTo();

    captured.handlers.onRefresh();

    expect(captured.handlers.onImport).toBe(onImport);
    expect(ProjectRefreshController.prototype.refresh).toHaveBeenCalledOnceWith(project.id);
  });
});
