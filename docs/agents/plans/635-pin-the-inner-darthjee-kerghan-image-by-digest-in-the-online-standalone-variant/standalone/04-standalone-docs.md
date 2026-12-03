# Standalone docs

- `docs/agents/standalone/inner-stack.md`:
  - service table: `kerghan` uses `${KERGHAN_IMAGE}`;
  - `/vault/.env` example: `KERGHAN_IMAGE=darthjee/kerghan:<v>@sha256:<digest>`;
  - "five `*_IMAGE` values";
  - replace "`KERGHAN_VERSION` stays a tag" with how the `darthjee/kerghan` digest comes from `release-kerghan` (and that local builds without `KERGHAN_DIGEST` are unpinned);
  - list `KERGHAN_IMAGE` in "Overriding an image";
  - the local build line (`KERGHAN_VERSION` build arg) gains the optional `KERGHAN_DIGEST`.
- `docs/agents/environment-variables/standalone.md`: add `KERGHAN_IMAGE` to the image-references row. Its source is the release digest, not `images`.
- `docs/agents/standalone/release-and-caveats.md`: under pins at release time, the inner `darthjee/kerghan` is pinned too (online by digest, offline saved from it).
- `docs/agents/specs.md`, the Standalone distribution entry: add `KERGHAN_IMAGE` to the listed image variables.

## Files to Change
- `docs/agents/standalone/inner-stack.md`: as above
- `docs/agents/environment-variables/standalone.md`: image-references row
- `docs/agents/standalone/release-and-caveats.md`: pins at release time
- `docs/agents/specs.md`: standalone entry's image-variable list
