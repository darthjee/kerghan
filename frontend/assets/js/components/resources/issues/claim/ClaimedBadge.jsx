import isClaimed from './isClaimed.js';

/**
 * The "Claimed" badge of the issue list.
 *
 * @param {{claim: ({expiresAt: string}|null)}} props - The issue's claim.
 * @returns {(React.ReactElement|null)} The badge, or `null` without an active claim.
 */
export default function ClaimedBadge({ claim }) {
  if (!isClaimed(claim)) {
    return null;
  }

  return <span className="badge text-bg-warning ms-2">Claimed</span>;
}
