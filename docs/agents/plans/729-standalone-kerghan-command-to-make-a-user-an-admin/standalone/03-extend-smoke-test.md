# Extend the smoke test

Add `check_make_admin`, run in both variants before the container restart. It calls the inner CLI through `docker exec -w /vault "$CONTAINER" docker compose exec -T kerghan node dist/auth/cli/make-admin.js <user>`:

1. register a user through `/auth/register.json` and keep its cookies;
2. `/auth/status.json` says it is not an admin;
3. promote it, and check the same session now reports an admin, with no new login;
4. promote it again: exit 0, "already an admin";
5. an unknown user: exit 4.

Send the `Origin` header that `OriginGuard` expects, and never print cookies or passwords in a failure message. Update the header comment and the final `OK` line.

## Files to Change

- `standalone/scripts/smoke_test.sh` — `check_make_admin`
