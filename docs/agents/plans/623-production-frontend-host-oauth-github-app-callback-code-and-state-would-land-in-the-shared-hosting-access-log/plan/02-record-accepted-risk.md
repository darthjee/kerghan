# Record the accepted risk

Add a section to `docs/agents/modules/integrations/security.md`, near "Secrets never logged", titled for example "Callback query in the production frontend access log (accepted risk, #623)". It should state:

- **Exposure:** the production frontend host is shared Apache hosting running a copied Tent tree. Its access-log format is the provider's stock `combined` (request line with query string, plus `Referer`), and it can't be changed from `.htaccess`. Each OAuth App / GitHub App callback's `code` and `state` (and the GitHub App's `installation_id`/`setup_action`) are therefore logged once, in the callback request line. The log is readable by the hosting account and the provider's root, and it rotates daily. This doesn't apply to the standalone image (Tent's safe format, #606/#622), to the error log, to the backend (`POST …/callback.json` body) or to password-reset tokens (URL fragment).
- **Why it's accepted:**
  - Redeeming a `code` needs the backend-only `client_secret`, and for the OAuth App also the server-side PKCE `code_verifier`.
  - Codes are single-use, expire in about 10 minutes and are redeemed right after the callback.
  - `state` is server-side, single-use and per-user.
  - `installation_id`/`setup_action` are identifiers, not credentials.
- **Load-bearing properties.** Weakening any of these reopens the risk, so they need a new review:
  - the `client_secret` stays backend-only;
  - PKCE stays on the OAuth App flow;
  - `state` stays single-use and server-side;
  - the callback is redeemed immediately;
  - the callback rule keeps `Referrer-Policy: no-referrer`, which the test from step 01 pins (link to it).
- **Rejected alternatives**, one line each: a backend-origin callback would move the leak to Render's request logs and add a public entry point that skips the proxy; moving the frontend to a host running the `darthjee/tent` image is out of proportion.
- **Optional hardening:** ask the hosting provider for a custom `LogFormat` without query string or `Referer`. Not required.

Follow the doc's existing style (short sections, links to code and other docs). If the page has a table of contents or an index linking its sections, update it.

## Files to Change
- `docs/agents/modules/integrations/security.md` — new accepted-risk section.
