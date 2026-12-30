# External Tooling

Kerghan depends on a few external, non-Kerghan-specific tools. Their full usage guides live
under `docs/agents/external/` and are kept out of the rest of `docs/agents/` so that agent
context isn't loaded with reference material for a tool it isn't touching. Read the linked guide
before making changes involving that tool.

- [How to Use Tent](external/tent/README.md) — the PHP reverse proxy Kerghan runs as its
  single entry point (`proxy/`). Consulted by the `proxy` agent for rule, middleware, or
  cache-configuration changes.
- [How to Use Navi](external/navi/README.md) — the cache warmer Kerghan runs after each
  release (`navi/`). Consulted by the `cache` agent for `navi_config.yaml`/resource-file
  changes — see [Cache Warmer](cache-warmer.md) for how Kerghan specifically uses it.
- [How to Use navi-hey-client](external/navi-client/README.md) — the CLI/library used by the
  `warm-up-cache` CircleCI job to push config into and trigger a warm-up run against a running
  Navi instance.
- [Vault](external/vault/README.md) — the Docker-in-Docker image that runs a `docker compose` stack
  inside a single container, shipping an app and its dependencies as one image exposing one
  port. Kerghan uses it as the base of `darthjee/kerghan-standalone` (see
  [Standalone Distribution](standalone.md)). Consulted by the `standalone` agent, which owns the
  Vault-based standalone distribution.
- [How to Use deku-swarm](external/deku-swarm/README.md) — a zero-dependency, queue-based
  worker pool for Node.js (extracted from Navi's job engine): you subclass `Job` with a
  `perform()`, and it handles queuing, worker allocation, cooldown-based retry, job chaining, and
  dead-lettering. Kerghan uses it to add background-worker capability to the backend
  (`backend/`). Consulted by the `backend` agent when defining jobs, registering job factories,
  or starting/stopping the engine.
- [Using the Pidgey Node.js Client](external/pidgey-nodejs/README.md) — `pidgey-client`, the
  official Node.js library for sending email through a Pidgey: authentication, sending,
  idempotency keys, errors, and compatibility. Consulted by the `backend` agent.
- [Pidgey `/v1` HTTP API](external/pidgey-api/README.md) — the wire protocol behind the client:
  obtaining a token, sending a message, retrying safely and reading failures. Consulted by the
  `backend` agent.
