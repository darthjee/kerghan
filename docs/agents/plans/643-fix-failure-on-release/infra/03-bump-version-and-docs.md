# Bump base versions and document the policy

Bump the four `*-base` versions so the next tag publishes the fixed images under a new version, and document the apt pinning policy.

- `version`: change `kerghan-base`, `circleci_kerghan-base`, `production_kerghan-base` and `vite_kerghan-base` from `0.1.3` to `0.1.4`. Do not touch consumers (they stay on `0.1.2`) and do not bump the application version.
- `docs/agents/architecture/infra/releases.md`, "Shared base Dockerfile" section: add a bullet on the rsync pin. Cover the following:
  - The pin is an apt version pattern, set per image in `build_args`.
  - Debian bookworm: `3.2.7-1+deb12u*`, which fixes upstream 3.2.7 and the deb12 revision and accepts any point build.
  - Ubuntu noble: `3.2.*`, which fixes upstream 3.2 and accepts any patch and distro build, because Ubuntu moved noble from 3.2.7 to 3.2.8 (#643).
  - Why there are no exact pins: Ubuntu and Debian archives only serve the newest build, so an exact pin breaks the release once a security update lands (#643).
  - The Debian pattern stays distro-specific, so a parent OS change fails loudly. The noble pattern is not distro-specific; that is accepted because parent images are digest-pinned in `images`.
  - The Dockerfile quotes the argument, so the shell does not expand the `*`.
- `docs/agents/folder-structure.md` line ~119 mentions the "rsync pin": reword to "rsync version pattern" if it reads as an exact version; otherwise leave it.

## Files to Change

- `version` — four `*-base` entries `0.1.3` → `0.1.4`.
- `docs/agents/architecture/infra/releases.md` — document the apt pinning policy.
- `docs/agents/folder-structure.md` — wording only, if needed.
