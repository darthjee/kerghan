import ProjectFieldsHelper from '../../../projects/pages/common/ProjectFieldsHelper.jsx';

const LABEL_STYLE = { overflowWrap: 'anywhere', whiteSpace: 'normal' };

/**
 * Render the badges of the chosen labels, each with its Remove button.
 *
 * @param {Array<string>} labels - The chosen names (React text, S1).
 * @param {{onLabelRemove: Function}} handlers - Event handlers.
 * @returns {React.ReactElement|null} The badges, or `null` without labels.
 */
function renderBadges(labels, handlers) {
  if (labels.length === 0) {
    return null;
  }

  return (
    <ul className="list-inline d-flex flex-wrap gap-1 mb-2">
      {labels.map((name) => (
        <li key={name} className="badge text-bg-light border text-start" style={LABEL_STYLE}>
          {name}
          <button
            type="button"
            className="btn-close ms-2"
            aria-label={`Remove label ${name}`}
            onClick={() => handlers.onLabelRemove(name)}
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * Rendering helper of the Labels field of the issue forms: type a name and add it, or remove a
 * badge.
 */
const IssueLabelsFieldHelper = {
  /**
   * Render the field. Enter in the input adds the name and never submits the form.
   *
   * @param {{labels: Array<string>, labelDraft: string, fieldErrors: object}} state - Form
   *   state.
   * @param {{onLabelDraftChange: Function, onLabelAdd: Function, onLabelRemove: Function}}
   *   handlers - Event handlers.
   * @returns {React.ReactElement} The field.
   */
  render(state, handlers) {
    const onKeyDown = (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        handlers.onLabelAdd();
      }
    };

    return (
      <div className="mb-3">
        <label className="form-label" htmlFor="issue-label">Labels</label>
        {renderBadges(state.labels, handlers)}
        <div className="d-flex gap-2">
          <input
            id="issue-label"
            type="text"
            className={`form-control${state.fieldErrors.labels ? ' is-invalid' : ''}`}
            value={state.labelDraft}
            onChange={handlers.onLabelDraftChange}
            onKeyDown={onKeyDown}
          />
          <button type="button" className="btn btn-outline-secondary" onClick={handlers.onLabelAdd}>Add</button>
        </div>
        {ProjectFieldsHelper.renderFieldError(state.fieldErrors.labels)}
      </div>
    );
  },
};

export default IssueLabelsFieldHelper;
