# Add the production-enable gate to the config docs

Add a short "Before enabling in production" subsection to both integration types' config docs. It is the gate the issue asks for: documentation only, no config guard, because a backend boot-time check can't tell which host serves the frontend. Each note should:

- link to the accepted-risk section added in step 02 (`../security.md#…`);
- say that the production frontend access log will record the callback's `code`/`state` once per callback, and that this is accepted;
- list the manual post-enable check: after the first real callback in production, read the host's access log (read-only) and confirm that `code`/`state` appear only on the callback request line and in no `Referer` field;
- mention, as optional and non-blocking, asking the hosting provider for a custom `LogFormat` without query string or `Referer`.

Keep both notes consistent; the GitHub App one also names `installation_id`/`setup_action`. Place them next to the existing text on enabling the type (`FRONTEND_BASE_URL`, callback URL derivation).

## Files to Change
- `docs/agents/modules/integrations/oauth-app/config-and-proxy.md` — "Before enabling in production" note.
- `docs/agents/modules/integrations/github-app/config-and-proxy.md` — "Before enabling in production" note.
