# Release docs

In `docs/agents/architecture/infra/releases.md`:
- `release-kerghan`: it records its index digest in `release/kerghan-digest` and persists it to the workspace.
- `release-kerghan-standalone`:
  - it attaches the workspace and fails without a valid digest;
  - both builds get `KERGHAN_DIGEST`;
  - step 1 now says `darthjee/kerghan` is saved from `darthjee/kerghan:<tag>@<digest>`, replacing the "the entry of the tag" wording.

## Files to Change
- `docs/agents/architecture/infra/releases.md`: digest hand-off and pinned save of `darthjee/kerghan`
