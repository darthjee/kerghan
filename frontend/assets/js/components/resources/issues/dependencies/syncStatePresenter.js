/**
 * The label and badge class of each `syncState` of a dependency.
 *
 * @type {Map<string, {label: string, className: string}>}
 */
const SYNC_STATES = new Map([
  ['synced', { label: 'Synced', className: 'badge text-bg-success' }],
  ['pending', { label: 'Pending', className: 'badge text-bg-info' }],
  ['local', { label: 'Local only', className: 'badge text-bg-light border' }],
  ['failed', { label: 'Sync failed', className: 'badge text-bg-danger' }],
]);

/**
 * Presents the `syncState` of a dependency entry.
 */
const SyncStatePresenter = {
  /**
   * Describe a sync state.
   *
   * @param {string} syncState - `synced`, `pending`, `local` or `failed`.
   * @returns {{label: string, className: string}|null} The badge's text and classes, or `null`
   *   for an unknown state.
   */
  present(syncState) {
    return SYNC_STATES.get(syncState) ?? null;
  },
};

export default SyncStatePresenter;
