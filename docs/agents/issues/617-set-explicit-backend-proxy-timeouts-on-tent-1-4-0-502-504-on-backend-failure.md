# Set explicit backend proxy timeouts on Tent 1.4.0 (502/504 on backend failure)

## Context

Prerequisite for #613.

The Tent bump itself already landed in #620 (`tent=1.4.0`; `scripts/bump_tent.sh --check` passes),
and `docs/agents/architecture/security.md` already records the recheck against
`darthjee/tent:1.4.0`. This issue covers only what #620 left open.

Tent `1.4.0` (darthjee/tent#315, merged in darthjee/tent#318) answers an empty `502` on a transport
failure and `504` on a curl timeout, and proxy handlers accept `connect_timeout` (default `5`) and
`timeout` (default `30`).

No backend proxy rule sets those params, so every proxied `.json` route relies on Tent's defaults.
The rule's `timeout` is how long one Apache/PHP worker is held per request while the backend is
hung. The worker pool is shared, so a modest request rate against a hung backend can use up every
worker for 30s and take the static frontend down too, even though the frontend does not need the
backend.

## What needs to be done

Proxy (`proxy` agent):

- Set `connect_timeout: 2` and `timeout: 10` explicitly on the backend proxy rule in:
  - `proxy/dev_configuration/rules/backend.php`
  - `proxy/prod_configuration/rules/backend.php`
- Add proxy tests proving the backend-failure behaviour (`502` when the backend is down, `504`
  when it hangs past the timeout), and that the rules carry the explicit timeouts.

Standalone (`standalone` agent):

- Set the same `connect_timeout: 2` / `timeout: 10` on
  `standalone/vault/tent/configuration/rules/backend.php`.

Out of scope: the probes (`/health.json`, `/ready.json`) — #613 gives them their own
`connect_timeout: 1` / `timeout: 2`.

Docs (architect):

- Proxy architecture doc: the timeout params on the backend rule and why (worker-pool exhaustion).
- `docs/agents/standalone/inner-stack.md` / `docs/agents/standalone/release-and-caveats.md`: the
  backend-down behaviour (`502`/`504`).

## Acceptance criteria

- [ ] The backend proxy rule sets `connect_timeout: 2` and `timeout: 10` in all three trees (dev,
      prod, standalone).
- [ ] With the backend stopped, every proxied `.json` route answers `502` with an empty body, never
      an empty `200`.
- [ ] With the backend hanging past 10s, it answers `504`.
- [ ] Proxy test and lint suites pass on `darthjee/tent-test:1.4.0`.
- [ ] Proxy architecture doc and standalone docs describe the timeouts and the `502`/`504`
      behaviour.
