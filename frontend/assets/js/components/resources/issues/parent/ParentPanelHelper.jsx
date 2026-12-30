import DescribedError from '../../projects/DescribedError.jsx';
import DependencyRow from '../dependencies/DependencyRow.jsx';
import IssuePicker from '../picker/IssuePicker.jsx';

/**
 * Render the row of a parent or sub-issue entry.
 *
 * @param {object} entry - The entry, as the API answers it.
 * @param {(React.ReactNode|null)} action - The row's action.
 * @returns {React.ReactElement} The row.
 */
function renderRow(entry, action) {
  return <DependencyRow key={entry.id} dependency={{ issue: entry, syncState: entry.syncState }} action={action} />;
}

/**
 * Render the parent's Remove button (no confirmation).
 *
 * @param {{busy: boolean, countdown: {active: boolean, label: (string|null)}}} state - Panel state.
 * @param {{onRemove: Function}} handlers - Event handlers.
 * @returns {React.ReactElement} The button, disabled during a write or a rate limit.
 */
function renderRemove(state, handlers) {
  return (
    <button
      type="button"
      className="btn btn-outline-danger btn-sm"
      disabled={state.busy || state.countdown.active}
      onClick={handlers.onRemove}
    >
      {state.countdown.active ? state.countdown.label : 'Remove'}
    </button>
  );
}

/**
 * Render one titled list, or "None." when it is empty.
 *
 * @param {string} title - The list's heading.
 * @param {Array<React.ReactElement>} rows - The rows.
 * @returns {React.ReactElement} The list.
 */
function renderList(title, rows) {
  return (
    <div className="mb-2">
      <h3 className="h6">{title}</h3>
      {rows.length === 0 ? <p className="text-muted small mb-0">None.</p> : <ul className="list-group">{rows}</ul>}
    </div>
  );
}

/**
 * Render what stands for the sub-issues before they loaded: the load error with Retry, or the
 * loading message.
 *
 * @param {{loadError: (string|null)}} state - Panel state.
 * @param {{onRetry: Function}} handlers - Event handlers.
 * @returns {React.ReactElement} The message.
 */
function renderPending(state, handlers) {
  if (state.loadError === null) {
    return <p className="text-muted mb-0">Loading sub-issues…</p>;
  }

  return (
    <div className="alert alert-danger py-1 mb-0 d-flex flex-wrap align-items-center gap-2" role="alert">
      <span>{state.loadError}</span>
      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={handlers.onRetry}>Retry</button>
    </div>
  );
}

/**
 * Render the parent and the sub-issues, or the single empty state.
 *
 * @param {object} state - Panel state.
 * @param {object} handlers - Event handlers.
 * @returns {React.ReactElement} The lists.
 */
function renderLists(state, handlers) {
  const { parent } = state.issue;
  const { subIssues } = state;

  if (!parent && subIssues?.length === 0) {
    return <p className="text-muted mb-2">No parent or sub-issues.</p>;
  }

  return (
    <>
      {renderList('Parent', parent ? [renderRow(parent, renderRemove(state, handlers))] : [])}
      {subIssues
        ? renderList('Sub-issues', subIssues.map((entry) => renderRow(entry, null)))
        : renderPending(state, handlers)}
    </>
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
 * Render the "Set parent" button, or the picker once it was opened. Nothing is offered while
 * the issue has a parent.
 *
 * @param {object} state - Panel state.
 * @param {object} handlers - Event handlers.
 * @returns {React.ReactElement|null} The button, the picker, or `null`.
 */
function renderSet(state, handlers) {
  if (state.issue.parent) {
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
          {state.countdown.active ? state.countdown.label : 'Set parent'}
        </button>
      </div>
    );
  }

  return (
    <IssuePicker
      excludedIds={[state.issue.id]}
      onPick={handlers.onPick}
      describePickError={handlers.describePickError}
      onClose={handlers.onCloseAdd}
      disabled={state.busy}
      countdown={state.countdown}
    />
  );
}

/**
 * Rendering helper of the parent panel.
 */
const ParentPanelHelper = {
  /**
   * Render the panel.
   *
   * @param {{issue: {id: string, parent: (object|null)}, subIssues: (Array<object>|null),
   *   loadError: (string|null), busy: boolean, error: (object|null), adding: boolean,
   *   countdown: {active: boolean, label: (string|null)}}} state - Panel state.
   * @param {{onRetry: Function, onRemove: Function, onOpenAdd: Function, onCloseAdd: Function,
   *   onPick: Function, describePickError: Function}} handlers - Event handlers.
   * @returns {React.ReactElement} The panel.
   */
  render(state, handlers) {
    return (
      <section className="card card-body mt-3" aria-label="Parent and sub-issues">
        {renderLists(state, handlers)}
        {renderError(state.error)}
        {renderSet(state, handlers)}
      </section>
    );
  },
};

export default ParentPanelHelper;
