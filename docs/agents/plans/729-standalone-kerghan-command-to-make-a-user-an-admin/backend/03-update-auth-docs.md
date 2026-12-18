# Update the Auth docs

Describe the current state, with no issue numbers.

- First admin: the command replaces the manual `UPDATE`. Give `kerghan make-admin <username>` for standalone and `yarn auth:make-admin <username>` (built code, inside the backend container) elsewhere. Document the rules, the exit codes, and why the command does not boot `AppModule`.
- User approval: `status` now also changes through this command (`pending` to `approved` only). Explain why: with approval required and no admin, nobody could approve the first one. `denied` stays final.
- Default user: list the command under the write paths that are blocked, and note that an already-admin default user succeeds without a write.

## Files to Change

- `docs/agents/modules/auth/admin-and-events.md` — "First admin"
- `docs/agents/modules/auth/user-approval.md` — transitions and the "only through approve and deny" rule
- `docs/agents/modules/auth/default-user/edit-blocking.md` — blocked write paths
