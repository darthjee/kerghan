# Tests

- Access matrix: add the route to `tests/support/registered-routes.ts` (rows and controllers), a fake service, and
  wire it in `build-issues-test-app.ts`. Include it in the matrix's recorded calls.
- DTO/HTTP: defaults, limits, `400` on invalid values.
- DB spec: matches across projects; excludes other users and deleted projects; open and closed; ordering and
  pagination; `%`, `_`, `\` literal; empty results; no internal ids in the response.
- Update any module-level source or canary specs that enumerate controllers or routes.

## Files to Change
- `backend/src/issues/tests/` and `tests/support/`.
