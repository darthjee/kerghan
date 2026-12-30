import React from 'react';
import IssueLabelsFieldHelper from '../../../../../../../../assets/js/components/resources/issues/pages/form/IssueLabelsFieldHelper.jsx';
import { findButton, findElements } from '../../../../../../../support/elementTree.js';
import { renderedOutput } from '../../../../../../../support/renderedOutput.js';

describe('IssueLabelsFieldHelper', () => {
  let handlers;

  beforeEach(() => {
    handlers = jasmine.createSpyObj('handlers', ['onLabelDraftChange', 'onLabelAdd', 'onLabelRemove']);
  });

  const treeOf = (overrides) => IssueLabelsFieldHelper.render({
    labels: [], labelDraft: '', fieldErrors: {}, ...overrides,
  }, handlers);
  const outputOf = (overrides) => renderedOutput(React.createElement('div', null, treeOf(overrides)));
  const inputOf = (tree) => findElements(tree, (node) => node.type === 'input')[0];

  it('shows a labelled input and no badge without labels', () => {
    const output = outputOf();

    expect(output.containsElement('label', 'Labels')).toBe(true);
    expect(output.containsTag('li')).toBe(false);
  });

  it('adds with the Add button, which does not submit', () => {
    const add = findButton(treeOf(), 'Add');

    expect(add.props.type).toBe('button');
    add.props.onClick();
    expect(handlers.onLabelAdd).toHaveBeenCalledTimes(1);
  });

  it('adds on Enter without submitting the form', () => {
    const event = { key: 'Enter', preventDefault: jasmine.createSpy('preventDefault') };

    inputOf(treeOf()).props.onKeyDown(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(handlers.onLabelAdd).toHaveBeenCalledTimes(1);
  });

  it('leaves other keys alone', () => {
    const event = { key: 'a', preventDefault: jasmine.createSpy('preventDefault') };

    inputOf(treeOf()).props.onKeyDown(event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(handlers.onLabelAdd).not.toHaveBeenCalled();
  });

  it('removes a label through its named button', () => {
    const [remove] = findElements(treeOf({ labels: ['bug'] }), (node) => node.props['aria-label'] === 'Remove label bug');

    expect(remove.props.type).toBe('button');
    remove.props.onClick();
    expect(handlers.onLabelRemove).toHaveBeenCalledOnceWith('bug');
  });

  it('shows the field error', () => {
    const output = outputOf({ fieldErrors: { labels: { message: 'Label cannot be blank' } } });

    expect(output.contains('is-invalid')).toBe(true);
    expect(output.contains('Label cannot be blank')).toBe(true);
  });

  it('renders a name with markup as text (S1)', () => {
    const output = outputOf({ labels: ['<b>x</b>'] });

    expect(output.contains('<b>')).toBe(false);
    expect(output.contains('&lt;b&gt;x&lt;/b&gt;')).toBe(true);
  });
});
