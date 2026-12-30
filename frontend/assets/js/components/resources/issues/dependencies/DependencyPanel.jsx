import { useCallback, useEffect, useMemo, useState } from 'react';
import useRateLimitCountdown from '../../../common/forms/hooks/useRateLimitCountdown.js';
import useFocusReread from '../sync/useFocusReread.js';
import describeAddError from './describeAddError.js';
import DependencyPanelController from './DependencyPanelController.js';
import DependencyPanelHelper from './DependencyPanelHelper.jsx';

/**
 * Build the effect that reads both lists and stops listening to the answers on cleanup.
 *
 * @param {DependencyPanelController} controller - The panel's controller.
 * @param {Function} load - Reads both lists.
 * @returns {Function} Effect callback, returning its cleanup.
 */
export function buildDependencyLoadEffect(controller, load) {
  return () => {
    load();
    return () => controller.dispose();
  };
}

/**
 * The "Blocked by" panel of the issue page: the issues blocking this one (removable), the ones
 * it blocks (read-only), and the picker adding a blocker.
 *
 * @description Both lists are read on mount, on window focus (at most every 30 s) and when the
 * issue gains or loses its GitHub link, since each entry's `syncState` depends on it. It never
 * affects the issue's own actions.
 * @param {{projectId: string, issue: object, onNotFound: Function}} props - The project's uuid,
 *   the issue shown and the callback for an issue that vanished (`404`).
 * @returns {React.ReactElement} The rendered panel.
 */
export default function DependencyPanel({ projectId, issue, onNotFound }) {
  const [lists, setLists] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [retryAfter, setRetryAfter] = useState(null);
  const [adding, setAdding] = useState(false);
  const countdown = useRateLimitCountdown(retryAfter);

  const controller = useMemo(() => new DependencyPanelController({
    setLists, setLoadError, setBusy, setError, setRetryAfter, onNotFound,
  }), [onNotFound]);

  const issueId = issue.id;
  const linked = Boolean(issue.link);
  const load = useCallback(() => controller.load(projectId, issueId), [controller, projectId, issueId]);

  useEffect(() => buildDependencyLoadEffect(controller, load)(), [controller, load, linked]);
  useFocusReread(load);

  return DependencyPanelHelper.render(
    {
      issueId, lists, loadError, busy, error, adding, countdown,
    },
    {
      onRetry: load,
      onRemove: (blockingIssueId) => controller.remove(projectId, issueId, blockingIssueId),
      onOpenAdd: () => setAdding(true),
      onCloseAdd: () => setAdding(false),
      onPick: (picked) => controller.add(projectId, issueId, picked.id),
      describePickError: describeAddError,
    },
  );
}
