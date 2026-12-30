import DependencyPanelHelper from '../../../../../../../assets/js/components/resources/issues/dependencies/DependencyPanelHelper.jsx';
import { buildDependency, ISSUE_ID, OTHER_ISSUE_ID, PROJECT_ID } from '../../../../../../support/dependenciesBuilders.js';
import { renderedOutput } from '../../../../../../support/renderedOutput.js';

describe('DependencyPanelHelper', () => {
  const idle = { active: false, secondsLeft: 0, label: null };
  const handlers = {
    onRetry: () => undefined,
    onRemove: () => undefined,
    onOpenAdd: () => undefined,
    onCloseAdd: () => undefined,
    onPick: () => undefined,
    describePickError: () => undefined,
  };
  const render = (overrides = {}) => renderedOutput(DependencyPanelHelper.render({
    issueId: ISSUE_ID,
    lists: { blockedBy: [], blocking: [] },
    loadError: null,
    busy: false,
    error: null,
    adding: false,
    countdown: idle,
    ...overrides,
  }, handlers));

  it('shows the loading message before the lists arrive', () => {
    expect(render({ lists: null }).contains('Loading dependencies…')).toBeTrue();
  });

  it('shows the load error with Retry', () => {
    const output = render({ lists: null, loadError: 'boom' });

    expect(output.contains('boom')).toBeTrue();
    expect(output.containsElement('button', 'Retry')).toBeTrue();
  });

  it('shows "No dependencies." when both lists are empty', () => {
    const output = render();

    expect(output.contains('No dependencies.')).toBeTrue();
    expect(output.contains('None.')).toBeFalse();
  });

  it('shows "None." for the only empty list', () => {
    const output = render({ lists: { blockedBy: [], blocking: [buildDependency()] } });

    expect(output.containsInOrder('Blocked by', 'None.', 'Blocking', 'Set up the database')).toBeTrue();
    expect(output.contains('No dependencies.')).toBeFalse();
    expect(output.contains('Remove')).toBeFalse();
  });

  it('renders a linked title, the state badge and Remove on a blocker', () => {
    const output = render({ lists: { blockedBy: [buildDependency()], blocking: [] } });

    expect(output.containsAttribute('href', `#/projects/${PROJECT_ID}/issues/${OTHER_ISSUE_ID}`)).toBeTrue();
    expect(output.containsElement('span', 'Open')).toBeTrue();
    expect(output.containsElement('button', 'Remove')).toBeTrue();
  });

  it('renders the title as plain text when an id is not a uuid', () => {
    [{ id: 'x' }, { projectId: '../x' }].forEach((issue) => {
      const output = render({ lists: { blockedBy: [], blocking: [buildDependency({}, issue)] } });

      expect(output.containsTag('a')).toBeFalse();
      expect(output.contains('Set up the database')).toBeTrue();
    });
  });

  it('renders every sync badge', () => {
    const entries = ['synced', 'pending', 'local', 'failed'].map((syncState, index) => (
      buildDependency({ syncState }, { id: `${ISSUE_ID.slice(0, -1)}${index}` })
    ));
    const output = render({ lists: { blockedBy: entries, blocking: [] } });

    ['Synced', 'Pending', 'Local only', 'Sync failed'].forEach((label) => {
      expect(output.containsElement('span', label)).toBeTrue();
    });
  });

  it('counts only the open blockers in the notice', () => {
    const blockedBy = [buildDependency(), buildDependency({}, { id: ISSUE_ID, state: 'closed' })];

    expect(render({ lists: { blockedBy, blocking: [] } }).contains('Blocked by 1 open issue(s).')).toBeTrue();
  });

  it('hides the notice without open blockers', () => {
    const blockedBy = [buildDependency({}, { state: 'closed' })];

    expect(render({ lists: { blockedBy, blocking: [buildDependency()] } }).contains('open issue(s)')).toBeFalse();
  });

  it('shows the countdown on a disabled Remove', () => {
    const output = render({
      lists: { blockedBy: [buildDependency()], blocking: [] },
      countdown: { active: true, secondsLeft: 9, label: 'Try again in 9 s' },
    });

    expect(output.containsElement('button', 'Try again in 9 s')).toBeTrue();
    expect(output.contains('disabled=""')).toBeTrue();
  });

  it('disables Remove while a write is in flight', () => {
    const output = render({ lists: { blockedBy: [buildDependency()], blocking: [] }, busy: true });

    expect(output.contains('disabled=""')).toBeTrue();
  });

  it('offers "Add a dependency" once the lists loaded', () => {
    expect(render().containsElement('button', 'Add a dependency')).toBeTrue();
    expect(render({ lists: null }).contains('Add a dependency')).toBeFalse();
  });

  it('shows the countdown on a disabled Add', () => {
    const output = render({ countdown: { active: true, secondsLeft: 9, label: 'Try again in 9 s' } });

    expect(output.containsElement('button', 'Try again in 9 s')).toBeTrue();
  });

  it('opens the picker in place of the button', () => {
    const output = render({ adding: true });

    expect(output.containsAttribute('aria-label', 'Search your issues')).toBeTrue();
    expect(output.contains('Add a dependency')).toBeFalse();
  });

  it('shows a write error', () => {
    expect(render({ error: { message: 'Issue not found' } }).contains('Issue not found')).toBeTrue();
  });

  it('renders a hostile title as text (S1)', () => {
    const output = render({ lists: { blockedBy: [buildDependency({}, { title: '<b>x</b>' })], blocking: [] } });

    expect(output.contains('<b>')).toBeFalse();
    expect(output.contains('&lt;b&gt;x&lt;/b&gt;')).toBeTrue();
  });
});
