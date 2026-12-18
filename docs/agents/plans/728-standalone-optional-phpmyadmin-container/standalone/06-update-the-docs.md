# Update the docs

- Remove phpMyAdmin from the out-of-scope list, and describe the service, the settings, the flags, the warnings and the `diagnose` lines.
- Write one section on using it safely, and link to it from the client's hints:
  - log in as `kerghan`; `root` is blocked;
  - remote access: an SSH tunnel, or an HTTPS reverse proxy with the default bind. Try the proxy recipe before documenting it;
  - opening `phpmyadmin-bind` to the network, and its risks;
  - changing the MySQL password on an existing installation: one command that changes it for `kerghan` and `root`, then `KERGHAN_MYSQL_PASSWORD` in `kerghan.env`, then `kerghan down && kerghan up`. Run the command on a test instance before documenting it, and keep the password out of the shell history and process list;
  - direct edits bypass the application's validation and events, so back up first.
- Document that the first start downloads the image, and that a failed download keeps Kerghan down until `kerghan up --no-phpmyadmin` or a successful retry.
- First admin: on standalone, the `UPDATE` can be run from phpMyAdmin.

## Files to Change

- `docs/agents/standalone.md` — out-of-scope list and page index
- `docs/agents/standalone/inner-stack.md` — service table, image variables, variants
- `docs/agents/standalone/client.md`, `docs/agents/standalone/config-files.md`, `docs/agents/standalone/client-diagnose.md` — flags, settings, output
- `docs/agents/standalone/client-config/` and `docs/agents/standalone/client-completion/behavior.md` — keys, wizard questions, completion
- `docs/agents/standalone/release-and-caveats.md` — smoke test, MySQL password, download caveat
- `docs/agents/environment-variables/standalone.md` — `PHPMYADMIN_IMAGE` and `COMPOSE_PROFILES`
- `docs/agents/modules/auth/admin-and-events.md` — first admin
- `docs/agents/specs.md`, `docs/agents/folder-structure.md` — only where they list the inner images or files
- `README.md` — the standalone section
