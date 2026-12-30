import DescribedError from '../../projects/DescribedError.jsx';

/**
 * Render the release error, shown only while there is one.
 *
 * @param {(object|null)} error - The described error.
 * @returns {React.ReactElement|null} The error, or `null`.
 */
function renderError(error) {
  return error === null ? null : <DescribedError error={error} className="alert alert-danger py-1 mt-2 mb-0" role="alert" />;
}

/**
 * Rendering helper of the claim panel.
 */
const ClaimPanelHelper = {
  /**
   * Render an active claim.
   *
   * @param {{claim: {expiresAt: string}, busy: boolean, error: (object|null),
   *   countdown: {active: boolean, label: (string|null)}}} state - Panel state.
   * @param {{onRelease: Function}} handlers - Event handlers.
   * @returns {React.ReactElement} The local expiry time, "Release" and the error.
   */
  render(state, handlers) {
    return (
      <section className="card card-body mb-3" aria-label="Claim">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <span className="me-auto">{`Claimed until ${new Date(state.claim.expiresAt).toLocaleString()}`}</span>
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            disabled={state.busy || state.countdown.active}
            onClick={handlers.onRelease}
          >
            {state.countdown.active ? state.countdown.label : 'Release'}
          </button>
        </div>
        {renderError(state.error)}
      </section>
    );
  },
};

export default ClaimPanelHelper;
