import IssueParentsClient from '../../../../client/IssueParentsClient.js';
import IssuesClient from '../../../../client/IssuesClient.js';
import ProjectErrorMessages from '../../projects/errors/errorMessages.js';

/**
 * Controller of the parent panel: loads the sub-issues and sets or removes the parent.
 *
 * @description Only one write runs at a time; a second one is ignored. Answers that are stale
 * or arrive after `dispose()` are ignored, and an `undefined` answer (session expired, the
 * login modal is open) changes nothing. A `404` on a load means the issue is gone.
 */
export default class ParentPanelController {
  #handlers;

  #clients;

  #requestId = 0;

  #loadedKey = null;

  #busy = false;

  #disposed = false;

  /**
   * Create the controller.
   *
   * @param {{setSubIssues: Function, setLoadError: Function, setBusy: Function,
   *   setError: Function, setRetryAfter: Function, onIssueChange: Function,
   *   onNotFound: Function}} handlers - Setters of the sub-issues (`null` until loaded), of the
   *   load error text, of whether a write is in flight, of the described error and of the
   *   seconds a rate limit asks to wait; the callback receiving the changed issue and the one
   *   for a vanished issue (`404`).
   * @param {{parents: typeof IssueParentsClient, issues: typeof IssuesClient}} [clients] -
   *   Client overrides.
   */
  constructor(handlers, clients = { parents: IssueParentsClient, issues: IssuesClient }) {
    this.#handlers = handlers;
    this.#clients = clients;
  }

  /**
   * Read the sub-issues. Once they loaded, a later failure other than `404` leaves them as
   * shown.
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

    this.#handlers.setLoadError(null);

    try {
      const answer = await this.#clients.parents.subIssues(projectId, issueId);

      if (answer && this.#isCurrent(requestId)) {
        this.#loadedKey = key;
        this.#handlers.setSubIssues(answer.subIssues);
      }
    } catch (error) {
      if (this.#isCurrent(requestId)) {
        this.#failLoad(error, key);
      }
    }
  }

  /**
   * Set the issue's parent.
   *
   * @description A parent already set re-reads the issue and shows the refusal in the panel. A
   * `404` re-reads the issue: when it is still there, the picked parent is what is missing.
   * Other failures are passed on, for the caller to show where the parent was picked.
   * @param {string} projectId - The project's uuid.
   * @param {string} issueId - The child issue's uuid.
   * @param {string} parentIssueId - The parent issue's uuid.
   * @returns {Promise<void>} Resolves once set; rejects with the call's error.
   */
  async set(projectId, issueId, parentIssueId) {
    if (this.#busy) {
      return;
    }

    this.#start();

    try {
      this.#adopt(await this.#clients.parents.setParent(projectId, issueId, { parentIssueId }));
    } catch (error) {
      await this.#failSet(error, projectId, issueId);
    } finally {
      this.#finish();
    }
  }

  /**
   * Remove the issue's parent. One that is already gone counts as removed.
   *
   * @param {string} projectId - The project's uuid.
   * @param {object} issue - The child issue.
   * @returns {Promise<void>} Resolves once the call settled.
   */
  async remove(projectId, issue) {
    if (this.#busy) {
      return;
    }

    this.#start();

    try {
      this.#adopt(await this.#clients.parents.removeParent(projectId, issue.id));
    } catch (error) {
      await this.#failRemove(error, projectId, issue);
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
    this.#handlers.setError(null);
    this.#handlers.setRetryAfter(null);
    this.#handlers.setBusy(true);
  }

  #finish() {
    this.#busy = false;
    this.#handlers.setBusy(false);
  }

  #isCurrent(requestId) {
    return !this.#disposed && requestId === this.#requestId;
  }

  #adopt(answer) {
    if (answer && !this.#disposed) {
      this.#handlers.onIssueChange(answer.issue);
    }
  }

  #failLoad(error, key) {
    if (ProjectErrorMessages.isIssueNotFound(error)) {
      this.#handlers.onNotFound();
      return;
    }

    if (this.#loadedKey !== key) {
      this.#handlers.setLoadError(ProjectErrorMessages.describe(error).message);
    }
  }

  #noteRateLimit(error) {
    if (ProjectErrorMessages.isRateLimit(error)) {
      this.#handlers.setRetryAfter(error.retryAfterSeconds);
    }
  }

  async #failSet(error, projectId, issueId) {
    if (this.#disposed) {
      return;
    }

    if (error?.code === 'ISSUE_PARENT_ALREADY_SET') {
      this.#handlers.setError(ProjectErrorMessages.describe(error));
      await this.#reread(projectId, issueId);
      return;
    }

    this.#noteRateLimit(error);

    if (ProjectErrorMessages.isIssueNotFound(error) && !await this.#reread(projectId, issueId)) {
      return;
    }

    throw error;
  }

  async #failRemove(error, projectId, issue) {
    if (this.#disposed) {
      return;
    }

    if (error?.code === 'ISSUE_PARENT_NOT_SET') {
      this.#handlers.onIssueChange({ ...issue, parent: null });
      return;
    }

    this.#noteRateLimit(error);
    this.#handlers.setError(ProjectErrorMessages.describe(error));

    if (ProjectErrorMessages.isIssueNotFound(error)) {
      await this.#reread(projectId, issue.id);
    }
  }

  // Resolves `false` when the issue turned out to be gone.
  async #reread(projectId, issueId) {
    try {
      const fresh = await this.#clients.issues.show(projectId, issueId);

      if (fresh && !this.#disposed) {
        this.#handlers.onIssueChange(fresh);
      }
    } catch (error) {
      if (ProjectErrorMessages.isIssueNotFound(error) && !this.#disposed) {
        this.#handlers.onNotFound();
        return false;
      }
    }

    return true;
  }
}
