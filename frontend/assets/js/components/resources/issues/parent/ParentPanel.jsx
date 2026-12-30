import { useCallback, useEffect, useMemo, useState } from 'react';
import useRateLimitCountdown from '../../../common/forms/hooks/useRateLimitCountdown.js';
import ProjectErrorMessages from '../../projects/errors/errorMessages.js';
import useFocusReread from '../sync/useFocusReread.js';
import ParentPanelController from './ParentPanelController.js';
import ParentPanelHelper from './ParentPanelHelper.jsx';

/**
 * Build the effect that reads the sub-issues and stops listening to the answers on cleanup.
 *
 * @param {ParentPanelController} controller - The panel's controller.
 * @param {Function} load - Reads the sub-issues.
 * @returns {Function} Effect callback, returning its cleanup.
 */
export function buildParentLoadEffect(controller, load) {
  return () => {
    load();
    return () => controller.dispose();
  };
}

/**
 * The parent panel of the issue page: the issue's parent (removable), its sub-issues
 * (read-only), and the picker setting a parent while there is none.
 *
 * @description The sub-issues are read on mount, on window focus (at most every 30 s) and when
 * the issue gains or loses its GitHub link, since each entry's `syncState` depends on it. The
 * parent is the issue's own field.
 * @param {{projectId: string, issue: object, onIssueChange: Function, onNotFound: Function}}
 *   props - The project's uuid, the issue shown, the callback receiving the changed issue and
 *   the one for an issue that vanished (`404`).
 * @returns {React.ReactElement} The rendered panel.
 */
export default function ParentPanel({
  projectId, issue, onIssueChange, onNotFound,
}) {
  const [subIssues, setSubIssues] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [retryAfter, setRetryAfter] = useState(null);
  const [adding, setAdding] = useState(false);
  const countdown = useRateLimitCountdown(retryAfter);

  const controller = useMemo(() => new ParentPanelController({
    setSubIssues, setLoadError, setBusy, setError, setRetryAfter, onIssueChange, onNotFound,
  }), [onIssueChange, onNotFound]);

  const issueId = issue.id;
  const linked = Boolean(issue.link);
  const load = useCallback(() => controller.load(projectId, issueId), [controller, projectId, issueId]);

  useEffect(() => buildParentLoadEffect(controller, load)(), [controller, load, linked]);
  useFocusReread(load);

  return ParentPanelHelper.render(
    {
      issue, subIssues, loadError, busy, error, adding, countdown,
    },
    {
      onRetry: load,
      onRemove: () => {
        setAdding(false);
        return controller.remove(projectId, issue);
      },
      onOpenAdd: () => setAdding(true),
      onCloseAdd: () => setAdding(false),
      onPick: (picked) => controller.set(projectId, issueId, picked.id),
      describePickError: ProjectErrorMessages.describe,
    },
  );
}
