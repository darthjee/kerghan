/**
 * Tell whether an issue's claim is active: it expires after now.
 *
 * @description A page read a while ago may hold a claim that expired since.
 * @param {({expiresAt: string}|null|undefined)} claim - The issue's claim.
 * @param {number} [now] - Current epoch milliseconds.
 * @returns {boolean} `true` for an unexpired claim.
 */
export default function isClaimed(claim, now = Date.now()) {
  return Boolean(claim) && Date.parse(claim.expiresAt) > now;
}
