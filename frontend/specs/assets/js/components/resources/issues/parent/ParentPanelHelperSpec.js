import React from 'react';
import ParentPanelHelper from '../../../../../../../assets/js/components/resources/issues/parent/ParentPanelHelper.jsx';
import DependencyRow from '../../../../../../../assets/js/components/resources/issues/dependencies/DependencyRow.jsx';
import IssuePicker from '../../../../../../../assets/js/components/resources/issues/picker/IssuePicker.jsx';
import { findButton, findElements } from '../../../../../../support/elementTree.js';
import { buildIssue, buildRelative, ISSUE_ID } from '../../../../../../support/issuesBuilders.js';
import { renderedOutput } from '../../../../../../support/renderedOutput.js';

describe('ParentPanelHelper', () => {
  let handlers;

  beforeEach(() => {
    handlers = jasmine.createSpyObj('handlers', ['onRetry', 'onRemove', 'onOpenAdd', 'onCloseAdd', 'onPick']);
  });

  const stateOf = (overrides) => ({
    issue: buildIssue(),
    subIssues: [],
    loadError: null,
    busy: false,
    error: null,
    adding: false,
    countdown: { active: false, secondsLeft: 0, label: null },
    ...overrides,
  });
  const treeOf = (overrides) => ParentPanelHelper.render(stateOf(overrides), handlers);
  const outputOf = (overrides) => renderedOutput(treeOf(overrides));
  const rowsOf = (tree) => findElements(tree, (node) => node.type === DependencyRow);
  const withParent = (parent = {}) => ({ issue: buildIssue({ parent: buildRelative(parent) }) });

  it('shows the empty state with Set parent', () => {
    const tree = treeOf();

    expect(renderedOutput(tree).contains('No parent or sub-issues.')).toBe(true);
    findButton(tree, 'Set parent').props.onClick();
    expect(handlers.onOpenAdd).toHaveBeenCalled();
  });

  it('shows the parent with Remove and no Set parent', () => {
    const tree = treeOf(withParent());
    const [row] = rowsOf(tree);

    expect(row.props.dependency.issue.title).toBe('Rework the authentication');
    expect(row.props.dependency.syncState).toBe('synced');
    row.props.action.props.onClick();
    expect(handlers.onRemove).toHaveBeenCalled();
    expect(findButton(tree, 'Set parent')).toBeUndefined();
  });

  it('shows the failed badge of the parent', () => {
    const output = outputOf(withParent({ syncState: 'failed', syncFailedReason: 'forbidden' }));

    expect(output.containsElement('span', 'Sync failed')).toBe(true);
  });

  it('shows the sub-issues as read-only rows', () => {
    const tree = treeOf({ subIssues: [buildRelative({ title: 'Child', state: 'closed' })] });
    const [row] = rowsOf(tree);

    expect(row.props.action).toBeNull();
    expect(renderedOutput(tree).containsInOrder('Parent', 'None.', 'Sub-issues', 'Child')).toBe(true);
  });

  it('keeps the parent while the sub-issues load, or fail with Retry', () => {
    expect(outputOf({ ...withParent(), subIssues: null }).contains('Loading sub-issues…')).toBe(true);

    const tree = treeOf({ subIssues: null, loadError: 'boom' });

    expect(renderedOutput(tree).contains('boom')).toBe(true);
    findButton(tree, 'Retry').props.onClick();
    expect(handlers.onRetry).toHaveBeenCalled();
  });

  it('opens a picker excluding the issue itself', () => {
    const [picker] = findElements(treeOf({ adding: true }), (node) => node.type === IssuePicker);

    expect(picker.props.excludedIds).toEqual([ISSUE_ID]);
    expect(picker.props.onPick).toBe(handlers.onPick);
    expect(picker.props.onClose).toBe(handlers.onCloseAdd);
  });

  it('disables Remove and Set parent during a write', () => {
    const [row] = rowsOf(treeOf({ ...withParent(), busy: true }));

    expect(row.props.action.props.disabled).toBeTrue();
    expect(findButton(treeOf({ busy: true }), 'Set parent').props.disabled).toBeTrue();
  });

  it('reads the countdown on the buttons during a rate limit', () => {
    const countdown = { active: true, secondsLeft: 3, label: 'Try again in 3 s' };

    expect(findButton(treeOf({ countdown }), 'Try again in 3 s').props.disabled).toBeTrue();
    expect(rowsOf(treeOf({ ...withParent(), countdown }))[0].props.action.props.children).toBe('Try again in 3 s');
  });

  it('shows the write error', () => {
    expect(outputOf({ error: { message: 'Cycle' } }).contains('Cycle')).toBe(true);
  });

  it('renders titles with markup as text (S1)', () => {
    const output = renderedOutput(React.createElement('div', null, treeOf({
      ...withParent({ title: '<b>x</b>' }), subIssues: [buildRelative({ id: ISSUE_ID, title: '<i>y</i>' })],
    })));

    expect(output.contains('<b>')).toBe(false);
    expect(output.contains('<i>')).toBe(false);
    expect(output.contains('&lt;b&gt;x&lt;/b&gt;')).toBe(true);
  });
});
