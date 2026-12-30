# Update tent and tent-test to 2.0.0

## Context

Kerghan runs `darthjee/tent` and `darthjee/tent-test` 1.5.0, pinned by digest in the root
`images` file. Tent 2.0.0 is a new major version. Tent is the single entry point of the app, and
its behaviour is part of the security model, so the upgrade needs a recheck.

## What needs to be done

- Infra: run `scripts/bump_tent.sh 2.0.0` (needs docker), which moves both images and every copy
  of the pins together.
- Infra: add `proxy/dev_configuration/.configured` to `.gitignore` (Tent 2.0.0 writes this marker
  on the first request).
- Proxy: recheck the five Tent behaviours listed in
  `docs/agents/architecture/security.md` ("Tent behaviours the security model relies on") against
  the 2.0.0 image, adapt configuration, middlewares and tests where 2.0.0 requires it, and move the
  verified version in the docs by hand.
- Proxy: run proxy tests and lint.
- After deploy, confirm production serves the app and not the new setup wizard. This is a
  post-release manual check; before merging, make sure the production and standalone
  configurations will not trigger the wizard.

## Acceptance criteria

- [ ] `scripts/bump_tent.sh 2.0.0` was run and `scripts/bump_tent.sh --check` passes
- [ ] `proxy/dev_configuration/.configured` is ignored by git
- [ ] The five Tent behaviours are rechecked on 2.0.0 and the docs state the verified version
- [ ] Proxy tests and lint pass
- [ ] Production and standalone deployments serve the app and not the setup wizard (production
      confirmed after deploy)
