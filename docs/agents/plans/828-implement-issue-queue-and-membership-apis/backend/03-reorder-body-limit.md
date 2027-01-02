# Reorder body limit

Give `/queues/:queueId/entries/reorder.json` alone a 256 KB JSON limit. The larger parser must be
registered with `app.use(path, ...)` before `app.init()`/`listen()`: module middleware would run
after Nest's global parser, which rejects above 100 KB.

Pitfall: Nest's Express adapter skips registering its global JSON parser when the router already
holds a layer named `jsonParser`, which is the name of `express.json()`'s function. Wrap it in a
differently named function, or every other route loses body parsing.

Put the wiring in one function used by both `main.ts` and the test apps. `express` is only a
transitive dependency today: declare it in `dependencies` and update the lockfile through
`docker-compose`.

Relies on: [writes](../../../specs/issue-queues/api.md#writes)

## Files to Change

- `backend/src/issues/issue-queue-body-limit.ts` (new): path, limit and `applyQueueBodyLimit(app)`.
- `backend/src/main.ts`: call it.
- `backend/package.json`, `backend/yarn.lock`: add `express`.
