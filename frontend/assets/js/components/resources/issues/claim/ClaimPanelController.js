import IssuesClient from '../../../../client/IssuesClient.js';
import ProjectErrorMessages from '../../projects/errors/errorMessages.js';

/**
 * Controller of the claim panel: releases the issue's claim.
 *
 * @description Only one call runs at a time. An answer arriving after `dispose()` is ignored,
 * and an `undefined` answer (session expired, the login modal is open) changes nothing.
 */
export default class ClaimPanelController {
  #handlers;

  #client;

  #busy = false;

  #disposed = false;

  /**
   * Create the controller.
   *
   * @param {{setBusy: Function, setError: Function, setRetryAfter: Function,
   *   onIssueChange: Function, onNotFound: Function}} handlers - Setters of whether the call is
   *   in flight, of the described error and of the seconds a rate limit asks to wait; the
   *   callback receiving the changed issue and the one for a vanished issue (`404`).
   * @param {typeof IssuesClient} [client] - Issues client override.
   */
  constructor(handlers, client = IssuesClient) {
    this.#handlers = handlers;
    this.#client = client;
  }

  /**
   * Listen to answers again (mount).
   *
   * @returns {void} Nothing.
   */
  start() {
    this.#disposed = false;
  }

  /**
   * Ignore any answer still in flight (unmount).
   *
   * @returns {void} Nothing.
   */
  dispose() {
    this.#disposed = true;
  }

  /**
   * Release the claim. One that is already gone counts as released.
   *
   * @param {string} projectId - The project's uuid.
   * @param {object} issue - The claimed issue.
   * @returns {Promise<void>} Resolves once the call settled.
   */
  async release(projectId, issue) {
    if (this.#busy) {
      return;
    }

    this.#busy = true;
    this.#handlers.setError(null);
    this.#handlers.setRetryAfter(null);
    this.#handlers.setBusy(true);

    try {
      const released = await this.#client.release(projectId, issue.id);

      if (released && !this.#disposed) {
        this.#handlers.onIssueChange(released);
      }
    } catch (error) {
      this.#fail(error, issue);
    } finally {
      this.#busy = false;
      this.#handlers.setBusy(false);
    }
  }

  #fail(error, issue) {
    if (this.#disposed) {
      return;
    }

    if (error?.code === 'ISSUE_NOT_CLAIMED') {
      this.#handlers.onIssueChange({ ...issue, claim: null });
      return;
    }

    if (ProjectErrorMessages.isIssueNotFound(error)) {
      this.#handlers.onNotFound();
      return;
    }

    if (ProjectErrorMessages.isRateLimit(error)) {
      this.#handlers.setRetryAfter(error.retryAfterSeconds);
    }

    this.#handlers.setError(ProjectErrorMessages.describe(error));
  }
}
