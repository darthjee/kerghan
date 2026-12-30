# Plan: Update tent and tent-test to 2.0.0

Issue: [784-update-tent-and-tent-test-to-2-0-0.md](../../issues/784-update-tent-and-tent-test-to-2-0-0.md)

## Overview
Move both Tent image pins to 2.0.0, ignore the dev setup marker, commit setup markers to the
production and standalone configurations so the new first-run wizard can never open there, and
record the recheck of the five Tent behaviours.

## Agents involved

- [infra](infra.md)
- [proxy](proxy.md)
- [standalone](standalone.md)
- architect: `docs/agents/architecture/security.md` (verified version 2.0.0, setup wizard note)

## Shared contracts

- Marker files: `proxy/prod_configuration/.configured` (proxy) and
  `standalone/vault/tent/configuration/.configured` (standalone), both committed, content
  `{"method":"committed"}` (never parsed by Tent).
- `proxy/dev_configuration/.configured` is written by Tent at runtime and is git-ignored (infra).
  Only that exact path is ignored.
- The proxy test `SharedRulesLayoutTest` asserts both committed markers and each tree's
  `configure.php` exist. The standalone tree is read from the checkout (mounted under
  `/kerghan` locally).

## Notes
- Investigation on the 2.0.0 images: Apache, PHP ini, entrypoint and existing `lib/` files are
  unchanged; the only addition is the setup wizard. All five behaviours hold; the `Host`
  case-sensitivity defect is not fixed. Proxy tests (135) and PHPCS pass with 2.0.0.
- The wizard opens only when `configure.php`, `configuration.json` and `.configured` are all
  absent. It is unauthenticated. All three current trees ship `configure.php`; the markers make a
  missing `configure.php` fail closed.
- Post-release manual check: production serves the app, not the wizard.
