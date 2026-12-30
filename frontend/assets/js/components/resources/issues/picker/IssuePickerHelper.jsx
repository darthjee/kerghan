import DescribedError from '../../projects/DescribedError.jsx';
import IssueStateBadge from '../IssueStateBadge.jsx';

/**
 * Render one pickable issue: title, state and project name, all as text (S1).
 *
 * @param {object} issue - The search result.
 * @param {boolean} disabled - Whether picking is off.
 * @param {Function} onPick - Receives the issue.
 * @returns {React.ReactElement} The row.
 */
function renderRow(issue, disabled, onPick) {
  return (
    <button
      key={issue.id}
      type="button"
      className="list-group-item list-group-item-action d-flex flex-wrap align-items-center gap-2"
      disabled={disabled}
      onClick={() => onPick(issue)}
    >
      <span style={{ overflowWrap: 'anywhere' }}>{issue.title}</span>
      <IssueStateBadge state={issue.state} />
      <span className="text-muted small ms-auto">{issue.projectName}</span>
    </button>
  );
}

/**
 * Render the results: the pickable issues, the no-match message, or the loading message.
 *
 * @param {object} state - Picker state.
 * @param {{onPick: Function}} handlers - Event handlers.
 * @returns {React.ReactElement|null} The results, or `null` when the first search failed.
 */
function renderResults(state, handlers) {
  if (state.results === null) {
    return state.loadError ? null : <p className="text-muted small mb-0">Searching…</p>;
  }

  if (state.results.length === 0) {
    return <p className="text-muted small mb-0">No matching issues.</p>;
  }

  const disabled = state.disabled || state.countdown.active;

  return (
    <div className="list-group mt-1">
      {state.results.map((issue) => renderRow(issue, disabled, handlers.onPick))}
    </div>
  );
}

/**
 * Render the errors and the rate-limit countdown, each only while there is one.
 *
 * @param {{loadError: (string|null), pickError: (object|null),
 *   countdown: {active: boolean, label: (string|null)}}} state - Picker state.
 * @returns {React.ReactElement} The messages.
 */
function renderMessages(state) {
  return (
    <>
      {state.loadError ? <div className="text-danger small" role="alert">{state.loadError}</div> : null}
      {state.pickError ? <DescribedError error={state.pickError} className="text-danger small" role="alert" /> : null}
      {state.countdown.active ? <div className="text-muted small" role="status">{state.countdown.label}</div> : null}
    </>
  );
}

/**
 * Rendering helper of the issue picker.
 */
const IssuePickerHelper = {
  /**
   * Render the picker.
   *
   * @param {{search: string, results: (Array<object>|null), loadError: (string|null),
   *   pickError: (object|null), disabled: boolean,
   *   countdown: {active: boolean, label: (string|null)}}} state - Picker state; `results`
   *   holds the pickable issues only, and is `null` until the first answer.
   * @param {{onSearchChange: Function, onPick: Function, onClose: Function}} handlers -
   *   Event handlers.
   * @returns {React.ReactElement} The search box with its results.
   */
  render(state, handlers) {
    return (
      <div className="mt-2">
        <div className="d-flex gap-2">
          <input
            type="search"
            className="form-control"
            aria-label="Search your issues"
            placeholder="Search your issues by title"
            maxLength={100}
            value={state.search}
            onChange={handlers.onSearchChange}
          />
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={handlers.onClose}>Close</button>
        </div>
        {renderMessages(state)}
        {renderResults(state, handlers)}
      </div>
    );
  },
};

export default IssuePickerHelper;
