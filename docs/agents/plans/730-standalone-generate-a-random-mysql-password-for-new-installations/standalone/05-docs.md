# Update the docs

Describe the behavior as it is after the change. New installations have a generated password; `kerghan` is the default only for installations created before it, until a reset.

## Files to Change
- `docs/agents/standalone/client.md` — the keys of a new `kerghan.env`, what `update-env` never adds, and `reset`
- `docs/agents/standalone/client-config/security.md` — the key is generated and can no longer be unset; the warning on a change
- `docs/agents/standalone/client-config/files.md` — known env keys, and rule 10 on `--unset`
- `docs/agents/standalone/client-config/configure.md` — the Docker call made when this key changes, if it states that there is none
- `docs/agents/standalone/phpmyadmin.md` — where to find the password, and the warning shown during the manual change
- `docs/agents/standalone/release-and-caveats.md` — the MySQL password caveat
- `docs/agents/environment-variables/standalone.md` — the `KERGHAN_MYSQL_PASSWORD` row
- `standalone/config.example` — the phpMyAdmin comments that give `kerghan` as the default
- `README.md` — only if its `kerghan.env` or `reset` text becomes inaccurate
