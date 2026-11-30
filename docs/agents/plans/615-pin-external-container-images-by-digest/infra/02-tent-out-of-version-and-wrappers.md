# Move Tent out of `version`; wrapper scripts

Remove `tent=` from the root `version` file. `version` goes back to holding only this repository's own versions. Every reader switches to the `tent` key of `images`.

- **`scripts/bump_tent.sh X.Y.Z`** becomes a thin wrapper: `bump_image.sh tent X.Y.Z` then `bump_image.sh tent-test X.Y.Z`. The two move in lockstep, per #612. On failure of the second, restore the first (or bump both through one all-or-nothing call, if `bump_image.sh` grows a multi-key form). `bump_tent.sh --check` delegates to `bump_image.sh --check`. Update its header comment: the source of truth is now `images`.
- **`scripts/bump_vault.sh X.Y.Z`** keeps its non-image edits (`VAULT_VERSION` in `standalone/install.sh`, the Vault installer URLs) and delegates the image pin to `bump_image.sh vault X.Y.Z`. Drop its own `FROM darthjee/vault:` sed, which would no longer match a reference with a digest.
- **`.claude/scripts/check_proxy.sh`** reads the `tent` value from `images` (the full pinned reference) instead of `tent=` from `version`, with the same "missing or empty" error.
- **`scripts/test/bump_tent.bats`** is reworked: the fixture tree has an `images` file instead of `tent=` in `version`; the wrapper bumps both keys with stubbed docker; `--check` delegates.

## Files to Change

- `version` — remove the `tent=` line.
- `scripts/bump_tent.sh` — wrapper around `bump_image.sh`.
- `scripts/bump_vault.sh` — delegate the image pin.
- `.claude/scripts/check_proxy.sh` — read `images`.
- `scripts/test/bump_tent.bats` — rework for `images` and the wrapper.
