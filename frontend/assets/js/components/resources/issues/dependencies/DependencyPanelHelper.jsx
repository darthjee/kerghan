import DescribedError from '../../projects/DescribedError.jsx';
import IssuePicker from '../picker/IssuePicker.jsx';
import DependencyRow from './DependencyRow.jsx';

/**
 * Render the Remove button of a "Blocked by" row (no confirmation).
 *
 * @param {object} dependency - The entry.
 * @param {{busy: boolean, countdown: {active: boolean, label: (string|null)}}} state - Panel state.
 * @param {{onRemove: Function}} handlers - Event handlers.
 * @returns {React.ReactElement} The button, disabled during a write or a rate limit.
 */
function renderRemove(dependency, state, handlers) {
  return (
    <button
      type="button"
      className="btn btn-outline-danger btn-sm"
      disabled={state.busy || state.countdown.active}
      onClick={() => handlers.onRemove(dependency.issue.id)}
    >
      {state.countdown.active ? state.countdown.label : 'Remove'}
    </button>
  );
}

/**
 * Render one titled list, or "None." when it is empty.
 *
 * @param {string} title - The list's heading.
 * @param {Array<object>} entries - The entries.
 * @param {Function} actionOf - Builds the action of a row, or `null`.
 * @returns {React.ReactElement} The list.
 */
function renderList(title, entries, actionOf) {
  return (
    <div className="mb-2">
      <h3 className="h6">{title}</h3>
      {entries.length === 0 ? <p className="text-muted small mb-0">None.</p> : (
        <ul className="list-group">
          {entries.map((entry) => (
            <DependencyRow key={entry.issue.id} dependency={entry} action={actionOf(entry)} />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Render the open-blockers notice, hidden when there are none.
 *
 * @param {Array<{issue: {state: string}}>} blockedBy - The "Blocked by" entries.
 * @returns {React.ReactElement|null} The notice, or `null`.
 */
function renderNotice(blockedBy) {
  const open = blockedBy.filter((entry) => entry.issue.state === 'open').length;

  return open === 0 ? null : <p className="mb-2">{`Blocked by ${open} open issue(s).`}</p>;
}

/**
 * Render both lists, or the single empty state.
 *
 * @param {object} state - Panel state, with loaded `lists`.
 * @param {object} handlers - Event handlers.
 * @returns {React.ReactElement} The lists.
 */
function renderLists(state, handlers) {
  const { blockedBy, blocking } = state.lists;

  if (blockedBy.length === 0 && blocking.length === 0) {
    return <p className="text-muted mb-2">No dependencies.</p>;
  }

  return (
    <>
      {renderNotice(blockedBy)}
      {renderList('Blocked by', blockedBy, (entry) => renderRemove(entry, state, handlers))}
      {renderList('Blocking', blocking, () => null)}
    </>
  );
}

/**
 * Render what precedes the lists: the load error with Retry, or the loading message.
 *
 * @param {{loadError: (string|null)}} state - Panel state, without loaded lists.
 * @param {{onRetry: Function}} handlers - Event handlers.
 * @returns {React.ReactElement} The message.
 */
function renderPending(state, handlers) {
  if (state.loadError === null) {
    return <p className="text-muted mb-0">Loading dependencies…</p>;
  }

  return (
    <div className="alert alert-danger py-1 mb-0 d-flex flex-wrap align-items-center gap-2" role="alert">
      <span>{state.loadError}</span>
      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={handlers.onRetry}>Retry</button>
    </div>
  );
}

/**
 * Render the write error, shown only while there is one.
 *
 * @param {(object|null)} error - The described error.
 * @returns {React.ReactElement|null} The error, or `null`.
 */
function renderError(error) {
  return error === null ? null : <DescribedError error={error} className="alert alert-danger py-1 mt-2 mb-0" role="alert" />;
}

/**
 * Render the "Add a dependency" button, or the picker once it was opened. Nothing is offered
 * until the lists loaded, since they decide what the picker leaves out.
 *
 * @param {object} state - Panel state.
 * @param {object} handlers - Event handlers.
 * @returns {React.ReactElement|null} The button, the picker, or `null`.
 */
function renderAdd(state, handlers) {
  if (!state.lists) {
    return null;
  }

  if (!state.adding) {
    return (
      <div className="mt-2">
        <button
          type="button"
          className="btn btn-outline-primary btn-sm"
          disabled={state.busy || state.countdown.active}
          onClick={handlers.onOpenAdd}
        >
          {state.countdown.active ? state.countdown.label : 'Add a dependency'}
        </button>
      </div>
    );
  }

  return (
    <IssuePicker
      excludedIds={[state.issueId, ...state.lists.blockedBy.map((entry) => entry.issue.id)]}
      onPick={handlers.onPick}
      describePickError={handlers.describePickError}
      onClose={handlers.onCloseAdd}
      disabled={state.busy}
      countdown={state.countdown}
    />
  );
}

/**
 * Rendering helper of the dependency panel.
 */
const DependencyPanelHelper = {
  /**
   * Render the panel.
   *
   * @param {{issueId: string, lists: ({blockedBy: Array<object>, blocking: Array<object>}|null),
   *   loadError: (string|null), busy: boolean, error: (object|null), adding: boolean,
   *   countdown: {active: boolean, label: (string|null)}}} state - Panel state.
   * @param {{onRetry: Function, onRemove: Function, onOpenAdd: Function, onCloseAdd: Function,
   *   onPick: Function, describePickError: Function}} handlers - Event handlers.
   * @returns {React.ReactElement} The panel.
   */
  render(state, handlers) {
    return (
      <section className="card card-body mt-3" aria-label="Dependencies">
        {state.lists ? renderLists(state, handlers) : renderPending(state, handlers)}
        {renderError(state.error)}
        {renderAdd(state, handlers)}
      </section>
    );
  },
};

export default DependencyPanelHelper;
