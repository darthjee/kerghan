# Split the spec into three files

Each file has a top-level `describe('AuthController automatic login (e2e)', …)` and keeps the existing nested `describe`/`it` titles, so the reporter output stays recognisable. Move the `it` bodies verbatim, replacing only `status(` with `autoLoginStatus(`, and the setup with `useAlwaysAuthenticatedApp()`.

- **`auth.controller.auto-login.e2e-spec.ts`** (rewritten, 10 `it`): `with always-authenticated on and the loopback default allowlist`, covering:
  - `with no cookie from an allowed IP` (8 `it`);
  - the two top-level `it` in that group: the 401 on a protected endpoint, and logging in again after logout.
- **`auth.controller.auto-login-cookies.e2e-spec.ts`** (new, 6 `it`): the same always-on group header, with these sub-groups:
  - `with an unknown refresh cookie` (2);
  - `with a valid refresh cookie of a denied user` (1);
  - `with a valid refresh cookie of a pending user` (1);
  - `with a valid refresh cookie` (2).
- **`auth.controller.auto-login-gating.e2e-spec.ts`** (new, 7 `it`):
  - the always-on group's `from a disallowed IP` (3), still under `useAlwaysAuthenticatedApp()`;
  - `with a configured allowlist` (2);
  - `with the default user enabled but always-authenticated off` (1);
  - `with the feature off` (1).

Each file imports only what it uses, so ESLint reports no unused imports.

## Files to Change
- `backend/src/auth/tests/auth.controller.auto-login.e2e-spec.ts`: reduced to the no-cookie / session-lifecycle group.
- `backend/src/auth/tests/auth.controller.auto-login-cookies.e2e-spec.ts`: new.
- `backend/src/auth/tests/auth.controller.auto-login-gating.e2e-spec.ts`: new.
