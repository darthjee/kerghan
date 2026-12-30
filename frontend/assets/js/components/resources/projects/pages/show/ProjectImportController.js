import IssueImportClient from '../../../../../client/IssueImportClient.js';
import ProjectErrorMessages from '../../errors/errorMessages.js';

/** Milliseconds between two reads of a running import's status. */
export const IMPORT_POLL_MS = 3000;

/** Codes of a refusal that means the project's repository changed under the page. */
const REPOSITORY_CODES = new Set(['PROJECT_HAS_NO_REPOSITORY', 'PROJECT_REPOSITORY_UNAVAILABLE']);

/**
 * Controller of the project header's "Import open issues" action.
 *
 * @description It reads the status when the page opens, starts a run, and while one is going
 * re-reads the status with a single pending timer, re-reading the list once when the run ends.
 * A failed status read is retried at the next tick; a `404` stops and re-reads the project; an
 * `undefined` answer (session expired) stops. A status answer older than the view adopted
 * since it was asked is ignored. `dispose()` clears the timer and ignores late answers.
 */
export default class ProjectImportController {
  #handlers;

  #client;

  #timers;

  #timer = null;

  #starting = false;

  #running = false;

  #version = 0;

  #disposed = false;

  /**
   * Create the controller.
   *
   * @param {{setImport: Function, setStarting: Function, setError: Function,
   *   onReloadList: Function, onReloadProject: Function}} handlers - Setters of the run's view,
   *   of the in-flight flag of the start call and of its described error, and the callbacks
   *   that re-read the list's page and the project.
   * @param {typeof IssueImportClient} [client] - Import client override.
   * @param {{set: Function, clear: Function}} [timers] - Injected timers.
   */
  constructor(handlers, client = IssueImportClient, timers = {
    set: (callback, ms) => setTimeout(callback, ms),
    clear: (id) => clearTimeout(id),
  }) {
    this.#handlers = handlers;
    this.#client = client;
    this.#timers = timers;
  }

  /**
   * Listen to answers and read the status once (page opening).
   *
   * @param {string} projectId - The project's uuid.
   * @param {boolean} hasRepository - Whether the project has a repository; without one nothing
   *   is read.
   * @returns {Promise<void>} Resolves once the read settled.
   */
  async load(projectId, hasRepository) {
    this.#disposed = false;

    if (hasRepository) {
      await this.#poll(projectId);
    }
  }

  /**
   * Start a run; ignored while a call or a run is going.
   *
   * @param {string} projectId - The project's uuid.
   * @returns {Promise<void>} Resolves once the call settled.
   */
  async start(projectId) {
    if (this.#starting || this.#running) {
      return;
    }

    this.#starting = true;
    this.#handlers.setStarting(true);
    this.#handlers.setError(null);

    try {
      const answer = await this.#client.start(projectId);

      this.adopt(projectId, answer?.import);
    } catch (error) {
      this.#refused(error);
    } finally {
      this.#starting = false;
      this.#handlers.setStarting(false);
    }
  }

  /**
   * Show a run's view, polling while it is running.
   *
   * @param {string} projectId - The project's uuid.
   * @param {(object|null|undefined)} view - The `import` of an answer; a missing one is ignored.
   * @returns {void} Nothing.
   */
  adopt(projectId, view) {
    if (!view || this.#disposed) {
      return;
    }

    const wasRunning = this.#running;

    this.#version += 1;
    this.#running = view.state === 'running';
    this.#handlers.setImport(view);

    if (this.#running) {
      this.#schedule(projectId);
      return;
    }

    this.#clear();

    if (wasRunning) {
      this.#handlers.onReloadList();
    }
  }

  /**
   * Clear the pending read and ignore late answers (unmount).
   *
   * @returns {void} Nothing.
   */
  dispose() {
    this.#disposed = true;
    this.#version += 1;
    this.#clear();
  }

  #schedule(projectId) {
    if (this.#timer === null) {
      this.#timer = this.#timers.set(() => {
        this.#timer = null;
        this.#poll(projectId);
      }, IMPORT_POLL_MS);
    }
  }

  #clear() {
    this.#timers.clear(this.#timer);
    this.#timer = null;
  }

  async #poll(projectId) {
    const version = this.#version;

    try {
      const answer = await this.#client.status(projectId);

      if (version === this.#version) {
        this.adopt(projectId, answer?.import);
      }
    } catch (error) {
      if (version === this.#version) {
        this.#failPoll(error, projectId);
      }
    }
  }

  #failPoll(error, projectId) {
    if (ProjectErrorMessages.isProjectNotFound(error)) {
      this.#clear();
      this.#handlers.onReloadProject();
      return;
    }

    this.#schedule(projectId);
  }

  #refused(error) {
    if (this.#disposed) {
      return;
    }

    if (ProjectErrorMessages.isProjectNotFound(error) || REPOSITORY_CODES.has(error?.code)) {
      this.#handlers.onReloadProject();
    }

    this.#handlers.setError(ProjectErrorMessages.describe(error));
  }
}
