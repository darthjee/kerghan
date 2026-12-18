# Update the standalone docs

Describe the current state, with no issue numbers.

- Document `kerghan make-admin`: usage, results, errors and exit codes, and that promotions are not recorded in the container log.
- phpMyAdmin is no longer the way to make a user an admin; keep it described as general data access.
- README: add the command to "Run" and drop the phpMyAdmin example about admins.

## Files to Change

- `docs/agents/standalone/client.md` — the command list and behavior
- `docs/agents/standalone/client-completion/behavior.md` — the command list, if it enumerates commands
- `docs/agents/standalone/phpmyadmin.md` — the "make a user an admin" passage
- `docs/agents/standalone.md` — any mention that no such command exists
- `README.md` — "Run Kerghan standalone"
