# Update the docs

Describe the current state only, with no issue or PR numbers.

- Operator commands: they boot a minimal module, so they start no workers, sync no issues and never touch the default user.
- Key rotation: the commands validate only the integrations keys (which must still differ from `KERGHAN_SECRET_KEY`), and fail at once when the database is unreachable, so run them again if MySQL is still starting.
- Check the comment about the `integrations-keys` entrypoint in the Jest config, and change it only if it is no longer accurate.

## Files to Change
- `docs/agents/modules/integrations/security.md` — operator commands section
- `docs/agents/environment-variables/key-rotation.md` — "Rotating `KERGHAN_INTEGRATIONS_KEY`" section
- `backend/jest.config.ts` — comment only, if needed
