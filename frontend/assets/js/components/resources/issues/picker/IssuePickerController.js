import IssuesClient from '../../../../client/IssuesClient.js';
import ListQuery from '../../projects/listQuery.js';

/** Delay between the last keystroke and the search, in milliseconds. */
export const ISSUE_PICKER_DEBOUNCE_MS = 300;

/** How many issues one search shows. */
export const ISSUE_PICKER_PER_PAGE = 20;

const LOAD_ERROR = 'Could not search your issues.';

/**
 * Controller of the issue picker: a debounced search over the caller's issues across every
 * project, ignoring answers that arrive out of order, and the picking of one of them.
 *
 * @description What picking does, and how its failure reads, are the caller's: both are given
 * to `pick`. An `undefined` search answer (session expired, the login modal is open) leaves
 * the state untouched.
 */
export default class IssuePickerController {
  #setSearch;

  #setResults;

  #setLoadError;

  #setPickError;

  #setPicking;

  #client;

  #requestId = 0;

  #timer = null;

  #picking = false;

  #disposed = false;

  /**
   * Create the controller.
   *
   * @param {{setSearch: Function, setResults: Function, setLoadError: Function,
   *   setPickError: Function, setPicking: Function}} setters - React state setters: the typed
   *   search, the found issues, the search error, the described pick error and whether a pick
   *   is in flight.
   * @param {typeof IssuesClient} [client] - Issues client override.
   */
  constructor({
    setSearch, setResults, setLoadError, setPickError, setPicking,
  }, client = IssuesClient) {
    this.#setSearch = setSearch;
    this.#setResults = setResults;
    this.#setLoadError = setLoadError;
    this.#setPickError = setPickError;
    this.#setPicking = setPicking;
    this.#client = client;
  }

  /**
   * Load the unsearched list (the newest issues).
   *
   * @returns {Promise<void>} Resolves once the load finishes.
   */
  async start() {
    this.#disposed = false;
    return this.#search('');
  }

  /**
   * Change the search text; the search runs after the debounce.
   *
   * @param {string} text - The typed text, truncated to the API's limit.
   * @returns {void} Nothing.
   */
  changeSearch(text) {
    const search = ListQuery.truncateSearch(text);

    this.#setSearch(search);
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#search(search), ISSUE_PICKER_DEBOUNCE_MS);
  }

  /**
   * Pick an issue; a second pick while one is in flight is ignored.
   *
   * @param {object} issue - The picked search result.
   * @param {Function} onPick - The caller's action, receiving the issue; it rejects on failure.
   * @param {Function} describeError - The caller's mapping of that failure to
   *   `{message, link?}`.
   * @returns {Promise<void>} Resolves once the action settled.
   */
  async pick(issue, onPick, describeError) {
    if (this.#picking) {
      return;
    }

    this.#picking = true;
    this.#setPicking(true);
    this.#setPickError(null);

    try {
      await onPick(issue);
    } catch (error) {
      if (!this.#disposed) {
        this.#setPickError(describeError(error));
      }
    } finally {
      this.#picking = false;

      if (!this.#disposed) {
        this.#setPicking(false);
      }
    }
  }

  /**
   * Stop the timer and ignore any answer still in flight (unmount).
   *
   * @returns {void} Nothing.
   */
  dispose() {
    this.#disposed = true;
    this.#requestId += 1;
    clearTimeout(this.#timer);
  }

  async #search(search) {
    this.#requestId += 1;
    const requestId = this.#requestId;

    try {
      const data = await this.#client.search({ search, perPage: ISSUE_PICKER_PER_PAGE });

      if (data && requestId === this.#requestId) {
        this.#setResults(data.issues);
        this.#setLoadError(null);
      }
    } catch (error) {
      if (requestId === this.#requestId) {
        this.#setLoadError(error?.message || LOAD_ERROR);
      }
    }
  }
}
