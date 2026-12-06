# Auth, workers, mail and other backend routes

"Product decision: epic #389" (`auth/user-approval.md`) and "epic #366" (`auth/default-user.md`) become links to the matching spec entries. "(decision #389)" drops. "Since #324 the token never ..." (`auth/sessions.md`) states only the current behavior. "e.g. #41's user-lookup/recovery-link tool" (`auth/admin-and-events.md`) describes the tool by what it does, or moves it to `future.md` if it is not built. In `workers.md`, the `[#479](../issues/479-...)` link drops and the fact stays. The Navi line becomes `darthjee/navi#1004`, `darthjee/navi#1005` and `darthjee/navi#1006`. In `mail.md`, the `[#39](../issues/39-...)` "first consumer" reference becomes current state. Keep every `TODO(#324-migration)` marker verbatim.

## Files to Change
- `docs/agents/modules/auth/user-approval.md`, `default-user.md`, `sessions.md`, `admin-and-events.md`
- `docs/agents/modules/workers.md`
- `docs/agents/modules/mail.md`
- Any remaining hit under `docs/agents/backend/` not covered by steps 01–02 (`backend/routes/auth.md` and `auth/login.md` contain only the excluded TODO marker)
