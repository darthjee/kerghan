import SyncStatePresenter from './syncStatePresenter.js';

/**
 * The sync badge of a dependency.
 *
 * @param {{syncState: string}} props - The dependency's sync state.
 * @returns {React.ReactElement|null} The badge, or `null` for an unknown state.
 */
export default function DependencySyncBadge({ syncState }) {
  const view = SyncStatePresenter.present(syncState);

  return view ? <span className={view.className}>{view.label}</span> : null;
}
