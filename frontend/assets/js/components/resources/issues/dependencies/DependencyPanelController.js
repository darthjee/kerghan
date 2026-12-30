import IssuesClient from '../../../../client/IssuesClient.js';
import ProjectErrorMessages from '../../projects/errors/errorMessages.js';

/**
 * Controller of the dependency panel: loads both lists and runs its writes.
 *
 * @description Only one write runs at a time; a second one is ignored. Answers that are stale
 * or arrive after `dispose()` are ignored, and an `undefined` answer (session expired, the
 * login modal is open) changes nothing. A `404` on a load means the issue is gone.
 */
export default class DependencyPanelController {
  #setLists;

  #setLoadError;

  #setBusy;

  #setError;

  #setRetryAfter;

  #onNotFound;

  #client;

  #requestId = 0;

  #loadedKey = null;

  #busy = false;

  #disposed = false;

  /**
   * Create the controller.
   *
   * @param {{setLists: Function, setLoadError: Function, setBusy: Function,
   *   setError: Function, setRetryAfter: Function, onNotFound: Function}} handlers - Setters of
   *   the `{blockedBy, blocking}` lists (`null` until loaded), of the load error text, of
   *   whether a write is in flight, of the described Remove error and of the seconds a rate
   *   limit asks to wait, and the callback for a vanished issue (`404`).
   * @param {typeof IssuesClient} [client] - Issues client override.
   */
  constructor({
    setLists, setLoadError, setBusy, setError, setRetryAfter, onNotFound,
  }, client = IssuesClient) {
    this.#setLists = setLists;
    this.#setLoadError = setLoadError;
    this.#setBusy = setBusy;
    this.#setError = setError;
    this.#setRetryAfter = setRetryAfter;
    this.#onNotFound = onNotFound;
    this.#client = client;
  }

  /**
   * Read both lists. Once they loaded, a later failure other than `404` leaves them as shown.
   *
   * @param {string} projectId - The project's uuid.
   * @param {string} issueId - The issue's uuid.
   * @returns {Promise<void>} Resolves once the read settled.
   */
  async load(projectId, issueId) {
    this.#disposed = false;
    this.#requestId += 1;
    const requestId = this.#requestId;
    const key = `${projectId}/${issueId}`;

    this.#setLoadError(null);

    try {
      const [blockedBy, blocking] = await Promise.all([
        this.#client.blockedBy(projectId, issueId),
        this.#client.blocking(projectId, issueId),
      ]);

      if (blockedBy && blocking && this.#isCurrent(requestId)) {
        this.#loadedKey = key;
        this.#setLists({ blockedBy: blockedBy.blockedBy, blocking: blocking.blocking });
      }
    } catch (error) {
      if (this.#isCurrent(requestId)) {
        this.#failLoad(error, key);
      }
    }
  }

  /**
   * Declare that the issue is blocked by another one.
   *
   * @description A duplicate or a `404` re-reads the lists. The failure is passed on, for the
   * caller to show where the issue was picked.
   * @param {string} projectId - The project's uuid.
   * @param {string} issueId - The blocked issue's uuid.
   * @param {string} blockingIssueId - The blocking issue's uuid.
   * @returns {Promise<void>} Resolves once added; rejects with the call's error.
   */
  async add(projectId, issueId, blockingIssueId) {
    if (this.#busy) {
      return;
    }

    this.#start();

    try {
      this.#adopt(await this.#client.addBlockedBy(projectId, issueId, { blockingIssueId }));
    } catch (error) {
      await this.#failAdd(error, projectId, issueId);
    } finally {
      this.#finish();
    }
  }

  /**
   * Remove a "blocked by" dependency. One that is already gone counts as removed.
   *
   * @param {string} projectId - The project's uuid.
   * @param {string} issueId - The blocked issue's uuid.
   * @param {string} blockingIssueId - The blocking issue's uuid.
   * @returns {Promise<void>} Resolves once the call settled.
   */
  async remove(projectId, issueId, blockingIssueId) {
    if (this.#busy) {
      return;
    }

    this.#start();

    try {
      this.#adopt(await this.#client.removeBlockedBy(projectId, issueId, { blockingIssueId }));
    } catch (error) {
      await this.#failRemove(error, projectId, issueId, blockingIssueId);
    } finally {
      this.#finish();
    }
  }

  /**
   * Ignore any answer still in flight (unmount).
   *
   * @returns {void} Nothing.
   */
  dispose() {
    this.#disposed = true;
    this.#requestId += 1;
  }

  #start() {
    this.#busy = true;
    this.#setError(null);
    this.#setRetryAfter(null);
    this.#setBusy(true);
  }

  #finish() {
    this.#busy = false;
    this.#setBusy(false);
  }

  #isCurrent(requestId) {
    return !this.#disposed && requestId === this.#requestId;
  }

  #adopt(answer) {
    if (answer) {
      this.#replaceBlockedBy(() => answer.blockedBy);
    }
  }

  #replaceBlockedBy(next) {
    if (this.#disposed) {
      return;
    }

    this.#requestId += 1;
    this.#setLists((lists) => lists && { ...lists, blockedBy: next(lists.blockedBy) });
  }

  #failLoad(error, key) {
    if (ProjectErrorMessages.isIssueNotFound(error)) {
      this.#onNotFound();
      return;
    }

    if (this.#loadedKey !== key) {
      this.#setLoadError(ProjectErrorMessages.describe(error).message);
    }
  }

  #noteRateLimit(error) {
    if (ProjectErrorMessages.isRateLimit(error)) {
      this.#setRetryAfter(error.retryAfterSeconds);
    }
  }

  async #failAdd(error, projectId, issueId) {
    if (this.#disposed) {
      return;
    }

    this.#noteRateLimit(error);

    if (error?.code === 'ISSUE_DEPENDENCY_ALREADY_EXISTS' || ProjectErrorMessages.isIssueNotFound(error)) {
      await this.load(projectId, issueId);
    }

    throw error;
  }

  async #failRemove(error, projectId, issueId, blockingIssueId) {
    if (this.#disposed) {
      return;
    }

    if (error?.code === 'ISSUE_DEPENDENCY_NOT_FOUND') {
      this.#replaceBlockedBy((entries) => entries.filter((entry) => entry.issue.id !== blockingIssueId));
      return;
    }

    this.#noteRateLimit(error);
    this.#setError(ProjectErrorMessages.describe(error));

    if (ProjectErrorMessages.isIssueNotFound(error)) {
      await this.load(projectId, issueId);
    }
  }
}
