# Split the spec into three files

Create three spec files. Each one opens `describe('GithubAppFlowService', ...)`, declares `let h: GithubAppHarness;` and calls `useGithubAppFlow((built) => { h = built; }, () => h);`. Each imports only what it uses. Replace the old `failures()` calls with `failures(h)` (or `failures(h, userId)`), and take `INSTALL` from the helpers. Move every test body otherwise verbatim: no assertion is changed, dropped or reordered.

| File | Content |
|---|---|
| `github-app-flow.service.start.spec.ts` | `describe('start')`, all of it (lines 45–131 of the current spec, including the `it.each` replace and validation tables) |
| `github-app-flow.service.callback.spec.ts` | `describe('callback')` with its success-path cases, from "creates an active row (201) from an install…" through "answers 422 (counted) in connect mode without any installation" (lines 134–238). Then the top-level `describe('pickInstallation')` (it imports `pickInstallation` from `../types/github-app/github-app-flow.service.js`). Keep the inline `JSON.stringify(result)` canary assertion. |
| `github-app-flow.service.callback-errors.spec.ts` | `describe('callback')` with the nested `describe('ownership')` and `describe('state')`, then the "replace target deleted meanwhile" (404), "label taken / cap reached meanwhile" (409), cool-off (423) and disabled (404) cases, then `describe('error mapping')` with its 10-row table and the "revokes the user token on every failure after the exchange" case (lines 240–391) |

Delete `github-app-flow.service.spec.ts`.

Check that each file is 300 lines or less (expected about 110, 150 and 190), and that `yarn lint` passes, including the `max-lines` and import-order rules. Then re-run the step-01 command with the new pattern `src/integrations/tests/github-app-flow.service` (it matches all three files) and confirm that `numTotalTests` and the sorted `fullName` list equal the baseline.

## Files to Change

- `backend/src/integrations/tests/github-app-flow.service.start.spec.ts`: new.
- `backend/src/integrations/tests/github-app-flow.service.callback.spec.ts`: new.
- `backend/src/integrations/tests/github-app-flow.service.callback-errors.spec.ts`: new.
- `backend/src/integrations/tests/github-app-flow.service.spec.ts`: deleted.
