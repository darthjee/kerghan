import IssuePickerHelper from '../../../../../../../assets/js/components/resources/issues/picker/IssuePickerHelper.jsx';
import { findElements } from '../../../../../../support/elementTree.js';
import { renderedOutput } from '../../../../../../support/renderedOutput.js';

describe('IssuePickerHelper', () => {
  const idle = { active: false, secondsLeft: 0, label: null };
  const issue = {
    id: 'a', title: '<b>x</b>', state: 'closed', projectId: 'p', projectName: 'Kerghan',
  };
  const base = {
    search: '', results: [issue], loadError: null, pickError: null, disabled: false, countdown: idle,
  };
  const handlers = { onSearchChange: () => undefined, onPick: () => undefined, onClose: () => undefined };
  const render = (overrides = {}) => renderedOutput(IssuePickerHelper.render({ ...base, ...overrides }, handlers));

  it('shows title as text, state badge and project name', () => {
    const output = render();

    expect(output.contains('&lt;b&gt;x&lt;/b&gt;')).toBeTrue();
    expect(output.containsElement('span', 'Closed')).toBeTrue();
    expect(output.containsElement('span', 'Kerghan')).toBeTrue();
  });

  it('says when nothing matches', () => {
    expect(render({ results: [] }).contains('No matching issues.')).toBeTrue();
  });

  it('shows the search as running before the first answer', () => {
    expect(render({ results: null }).contains('Searching…')).toBeTrue();
    expect(render({ results: null, loadError: 'boom' }).contains('Searching…')).toBeFalse();
  });

  it('shows the search and pick errors', () => {
    const output = render({ loadError: 'boom', pickError: { message: 'refused' } });

    expect(output.contains('boom')).toBeTrue();
    expect(output.contains('refused')).toBeTrue();
  });

  it('disables picking during a countdown, showing it', () => {
    const output = render({ countdown: { active: true, secondsLeft: 9, label: 'Try again in 9 s' } });

    expect(output.contains('Try again in 9 s')).toBeTrue();
    expect(output.contains('disabled=""')).toBeTrue();
  });

  it('disables picking when told to', () => {
    expect(render({ disabled: true }).contains('disabled=""')).toBeTrue();
  });

  it('hands the picked issue to onPick', () => {
    const onPick = jasmine.createSpy('onPick');
    const tree = IssuePickerHelper.render(base, { ...handlers, onPick });
    const [row] = findElements(tree, (node) => node.type === 'button' && node.key === 'a');

    row?.props.onClick();

    expect(onPick).toHaveBeenCalledOnceWith(issue);
  });
});
