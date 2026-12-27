# Issue: Sync the Pidgey guides

## Description

Kerghan is going to send email through Pidgey with `pidgey-client` 0.4.0 (#769). The Pidgey guides under `docs/agents/external/` are outdated, and the `pidgey-api` guides they link to are missing.

## Scope

- Copy `docs/guides/pidgey-nodejs` and `docs/guides/pidgey-api` from the [`pidgey` repository](https://github.com/darthjee/pidgey) (`main`) to `docs/agents/external/pidgey-nodejs/` and `docs/agents/external/pidgey-api/`. The source folder names are kept, so the links between the two folders work.
- Remove the old flat Pidgey files at the root of `docs/agents/external/`: `README.md`, `authentication.md`, `errors.md`, `idempotency.md`, `limits-and-compatibility.md` and `sending.md`.
- In `docs/agents/external.md`, point the existing Node.js client entry to `external/pidgey-nodejs/README.md` and add an entry for `external/pidgey-api/README.md`. Say that the `backend` agent consults them.
- Copy the guides unchanged, including the minimum version they state, with one exception: the link in `pidgey-api/README.md` to `../pidgey-python/README.md` points to that file on GitHub instead.

Out of scope: the Python guides, the `pidgey-client` dependency and any code change (#771).

## Decisions

- **Alternative not taken:** linking to the guides on GitHub instead of copying them. Every other external tool is kept locally under `docs/agents/external/`, so agents can read it without network access.
- **Compatibility:** documentation only. The only reference to the old files is the index in `docs/agents/external.md`.
- **Security:** the guides use placeholder hosts and tokens; keep it that way.
- **Sequencing:** independent of the other sub-issues, and can be done now, before `pidgey-client` 0.4.0 is published.
- **Responsible agent:** `architect`.

## Acceptance criteria

- `pidgey-nodejs/` and `pidgey-api/` match the source, except for the one link above.
- Relative links in the copied guides resolve.
- No Pidgey guide is left at the root of `docs/agents/external/`.
