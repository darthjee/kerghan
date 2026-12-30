import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import IssuePicker, { buildIssuePickerEffect, pickableIssues } from '../../../../../../../assets/js/components/resources/issues/picker/IssuePicker.jsx';
import IssuePickerController from '../../../../../../../assets/js/components/resources/issues/picker/IssuePickerController.js';
import IssuePickerHelper from '../../../../../../../assets/js/components/resources/issues/picker/IssuePickerHelper.jsx';

describe('IssuePicker', () => {
  let captured;
  const onPick = () => undefined;
  const describePickError = () => undefined;
  const onClose = () => undefined;

  beforeEach(() => {
    spyOn(IssuePickerHelper, 'render').and.callFake((state, handlers) => {
      captured = { state, handlers };
      return React.createElement('div');
    });
    renderToStaticMarkup(React.createElement(IssuePicker, {
      excludedIds: [], onPick, describePickError, onClose,
    }));
  });

  it('starts searching, enabled and without a countdown', () => {
    expect(captured.state.results).toBeNull();
    expect(captured.state.disabled).toBeFalse();
    expect(captured.state.countdown.active).toBeFalse();
    expect(captured.handlers.onClose).toBe(onClose);
  });

  it('hands the search and the pick to the controller, with the caller\'s behaviour', () => {
    spyOn(IssuePickerController.prototype, 'changeSearch');
    spyOn(IssuePickerController.prototype, 'pick').and.resolveTo();

    captured.handlers.onSearchChange({ target: { value: 'bug' } });
    captured.handlers.onPick({ id: 'a' });

    expect(IssuePickerController.prototype.changeSearch).toHaveBeenCalledOnceWith('bug');
    expect(IssuePickerController.prototype.pick).toHaveBeenCalledOnceWith({ id: 'a' }, onPick, describePickError);
  });

  it('never offers an excluded issue', () => {
    expect(pickableIssues([{ id: 'a' }, { id: 'b' }], ['a'])).toEqual([{ id: 'b' }]);
    expect(pickableIssues([{ id: 'a' }], ['a'])).toEqual([]);
    expect(pickableIssues(null, ['a'])).toBeNull();
  });

  it('starts on mount and disposes on cleanup', () => {
    const controller = jasmine.createSpyObj('controller', ['start', 'dispose']);
    const cleanup = buildIssuePickerEffect(controller)();

    expect(controller.start).toHaveBeenCalledTimes(1);
    cleanup();

    expect(controller.dispose).toHaveBeenCalledTimes(1);
  });
});
