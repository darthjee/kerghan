# Plan: Production frontend host: OAuth/GitHub App callback code and state would land in the shared-hosting access log

Issue: [623-production-frontend-host-oauth-github-app-callback-code-and-state-would-land-in-the-shared-hosting-access-log.md](../../issues/623-production-frontend-host-oauth-github-app-callback-code-and-state-would-land-in-the-shared-hosting-access-log.md)

## Overview

Accept and document the residual risk (option 4). Add a proxy end-to-end test that pins the callback landing rule's protective headers. Record the accepted risk in the Integrations security doc. Add a "Before enabling in production" note to the OAuth App and GitHub App config docs. No runtime code, URL, registration or flow changes.

## Context

The production frontend host runs a copied Tent tree on shared Apache hosting, with the provider's stock `combined` access-log format (full request line plus `Referer`). GitHub redirects the OAuth App and GitHub App callbacks to `/integrations/oauth_app/callback` and `/integrations/github_app/callback` on that host with `?code=…&state=…`. Once the integrations are enabled, each callback's `code` and `state` will be logged once, in the request line.

The callback rule in `proxy/prod_configuration/rules/frontend.php` already sends `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and the CSP. That is why the values don't also show up in the `Referer` of the SPA's follow-up requests. No test pins this today.

The logged values can't be used on their own:

- Redeeming either `code` needs the backend-only `client_secret`; the OAuth App flow also needs the server-side PKCE `code_verifier`.
- Both codes are single-use, expire in about 10 minutes and are redeemed right after the callback.
- `state` is server-side, single-use and per-user.

The user accepted this residual risk. Asking the hosting provider for a custom `LogFormat` is optional hardening only.

## Steps

- [01 — Pin the callback rule's headers](plan/01-pin-callback-rule-headers.md)
- [02 — Record the accepted risk](plan/02-record-accepted-risk.md)
- [03 — Add the production-enable gate to the config docs](plan/03-production-enable-gate.md)

## CI Checks

- `proxy/`: `docker-compose run proxy_tests` (CI job: `proxy_extension_tests`)

## Notes

- Step 01 is inside the `proxy` agent's scope (`proxy/extension/tests`). Follow `.claude/agents/proxy.md`'s conventions, or dispatch it to the `proxy` agent. Steps 02–03 are documentation (architect).
- Test only the canonical prod rule file (`proxy/prod_configuration/rules/frontend.php`), loaded through `RuleLoader`. `proxy/dev_configuration/rules/frontend.php` is a separate dev-only file and stays out of scope.
- The change touches a Tent rule's security header contract and the Integrations security doc: run the `security` agent's review on the PR, as the issue asks.
- Don't change `frontend.php` itself. If the new test reveals that a header is missing, that is a real bug: fix it in the rule, and say so in the PR.
