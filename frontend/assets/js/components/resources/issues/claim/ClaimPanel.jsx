import { useEffect, useMemo, useState } from 'react';
import useRateLimitCountdown from '../../../common/forms/hooks/useRateLimitCountdown.js';
import ClaimPanelController from './ClaimPanelController.js';
import ClaimPanelHelper from './ClaimPanelHelper.jsx';
import isClaimed from './isClaimed.js';

/**
 * Build the effect that stops listening to the answers on cleanup.
 *
 * @param {ClaimPanelController} controller - The panel's controller.
 * @returns {Function} Effect callback, returning its cleanup.
 */
export function buildClaimEffect(controller) {
  return () => {
    controller.start();
    return () => controller.dispose();
  };
}

/**
 * The claim of the issue page: until when the issue is claimed, and "Release". A claim disables
 * no other action.
 *
 * @param {{projectId: string, issue: object, onIssueChange: Function, onNotFound: Function}}
 *   props - The project's uuid, the issue shown, the callback receiving the changed issue and
 *   the one for an issue that vanished (`404`).
 * @returns {(React.ReactElement|null)} The panel, or `null` without an active claim.
 */
export default function ClaimPanel({
  projectId, issue, onIssueChange, onNotFound,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [retryAfter, setRetryAfter] = useState(null);
  const countdown = useRateLimitCountdown(retryAfter);

  const controller = useMemo(() => new ClaimPanelController({
    setBusy, setError, setRetryAfter, onIssueChange, onNotFound,
  }), [onIssueChange, onNotFound]);

  useEffect(() => buildClaimEffect(controller)(), [controller]);

  if (!isClaimed(issue.claim)) {
    return null;
  }

  return ClaimPanelHelper.render(
    {
      claim: issue.claim, busy, error, countdown,
    },
    { onRelease: () => controller.release(projectId, issue) },
  );
}
