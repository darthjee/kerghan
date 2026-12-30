# Claims

Show "Claimed until <time>" with "Release" on the issue page and a "Claimed" badge in the list. A
claim disables no other action.

Relies on: [frontend: Claims](../../../specs/next-workable-issue/frontend.md#claims),
[next-issue: Claims and Release](../../../specs/next-workable-issue/next-issue.md#claims).

## Files to Change

- `issues/claim/isClaimed.js` (new): a claim is active when `expiresAt` is after now, so a stale
  page does not show an expired one.
- `issues/claim/ClaimedBadge.jsx` (new): returns `null` without an active claim.
- `issues/claim/ClaimPanel.jsx` (new): returns `null` without an active claim; the local time,
  "Release", the inline error and the rate-limit countdown (hooks run before the early return).
- `issues/claim/ClaimPanelController.js` (new): `release` calls `IssuesClient.release` and adopts
  the returned issue (bare, not `{issue}`); `ISSUE_NOT_CLAIMED` sets `claim: null`; `404` calls
  `onNotFound`; other errors are described; one call at a time; `undefined` changes nothing.
- `issues/pages/show/IssuePageHelper.jsx`: render `ClaimPanel` under the header.
- `issues/list/helpers/IssuesTableHelper.jsx`: render `ClaimedBadge` in the title cell.
- Specs: `claim/isClaimedSpec.js`, `ClaimedBadgeSpec.js`, `ClaimPanelSpec.js`,
  `ClaimPanelControllerSpec.js` (no `claimId` sent, `ISSUE_NOT_CLAIMED` as done);
  `IssuesTableHelperSpec.js`, `IssuePageHelperSpec.js`; the `claim/` folder in
  `issues/securityStaticSpec.js`.
