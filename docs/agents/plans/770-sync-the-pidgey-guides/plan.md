# Plan: Sync the Pidgey guides

Issue: [770-sync-the-pidgey-guides.md](../../issues/770-sync-the-pidgey-guides.md)

## Overview

Replace the six flat Pidgey guides in `docs/agents/external/` with copies of the `pidgey` repository's `pidgey-nodejs` and `pidgey-api` guide folders, and update the index. Documentation only, done by the architect (no specialist agent owns `docs/`).

## Context

Kerghan is going to send email through Pidgey (#769, #771). The current guides are outdated and link to `pidgey-api` guides that are not in this repository.

The source is `docs/guides/` on `main` of https://github.com/darthjee/pidgey (last change to these folders when planning: `8232b06`). Use a local checkout at an up-to-date `main`, or fetch the files with `gh api`.

## Implementation Steps

### Step 1 — Replace the guides

Delete the six flat files at the root of `docs/agents/external/`. Copy `docs/guides/pidgey-nodejs/` and `docs/guides/pidgey-api/` from the source into `docs/agents/external/` under the same folder names. Copy the files unchanged, except in `pidgey-api/README.md`: replace the link target `../pidgey-python/README.md` with `https://github.com/darthjee/pidgey/blob/main/docs/guides/pidgey-python/README.md`.

### Step 2 — Update the index and verify

In `docs/agents/external.md`, point the "Using the Pidgey Node.js Client" entry to `external/pidgey-nodejs/README.md`, and add an entry for `external/pidgey-api/README.md` (the Pidgey `/v1` HTTP API). Both say the `backend` agent consults them.

Then check that `diff -r` against the source shows only the one link change, that every relative link in the two new folders resolves to a file, and that nothing still links to the removed files.

## Files to Change

- `docs/agents/external/{README,authentication,errors,idempotency,limits-and-compatibility,sending}.md` — removed.
- `docs/agents/external/pidgey-nodejs/*.md` — new, copied from the source.
- `docs/agents/external/pidgey-api/*.md` — new, copied from the source.
- `docs/agents/external.md` — updated Pidgey entry and a new one for the API guides.

## Notes

- The guides state `pidgey-client` `0.1.0` as their minimum version; keep it.
- `pidgey-client` 0.4.0 is not needed for this issue.
- No CI job covers these files.
