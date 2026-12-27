# Add the dependency

Add `pidgey-client` pinned to exactly `0.4.0` (`docker-compose run kerghan_tests yarn add pidgey-client@0.4.0 --exact`).

The package is ESM-only and Jest runs CommonJS: give it the same `transform` and `transformIgnorePatterns` treatment as `deku-swarm`. Its `lib/` has no `import.meta`, so the SWC CommonJS transform is enough.

## Files to Change
- `backend/package.json`, `backend/yarn.lock` — the new dependency.
- `backend/jest.base.cjs` — compile `pidgey-client` for Jest, keeping `deku-swarm`.
