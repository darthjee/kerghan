# Digest-aware drift comparison for up and diagnose

In `standalone/bin/kerghan`:

- Add a helper, e.g. `image_strip_digest <ref>`, that prints the reference without `@sha256:…`, and a shared comparison `image_matches <current> <wanted>`:
  - equal strings → match;
  - same reference without digest, both carrying a digest, digests differ → no match (a re-pushed tag);
  - same reference without digest, current has no digest, wanted has one → **match** (no needless restart for containers started by tag);
  - anything else → no match.
- `recreate_reason`:
  - parse repo/tag/version/variant from the **digest-stripped** references, so `${current##*:}` no longer yields the hex digest;
  - use `image_matches` for the "same image" early return;
  - add a reason line for the digest-only difference at the same version/variant, e.g. `echo "image digest changed"` (recreate).
  - The version compare, downgrade guard, variant and port logic are otherwise unchanged.
- `diagnose` (E7 block): replace `[ "$want_image" != "$image" ]` with `! image_matches "$image" "$want_image"`, so `diagnose` and `up` never disagree. Add an `[info]` line telling whether the client is digest-pinned: stamped digest for the configured variant and no overriding `image-tag`, versus pulled by tag (unstamped client or `image-tag` override). Keep the existing `diag_line` style.
- `cmd_update`'s downgrade hint and `update_downgrade_hint` receive `running_image` output. Check that they parse it via the stripped reference, so a digest reference never breaks the version parsing.

bats:
- `recreate_reason`: digest vs same digest (no recreate), digest vs different digest at the same version (recreate, "image digest changed"), tag-only current vs digest wanted at the same version (no recreate), upgrade/downgrade with digest references (same outcomes as today).
- `diagnose`: pinned vs unpinned info line; no "config wants image" line when only the wanted reference gained a digest.
- `update`: downgrade hint with a running digest reference.

## Files to Change
- `standalone/bin/kerghan` — `image_strip_digest`, `image_matches`, `recreate_reason`, `diagnose`, update hint parsing.
- `standalone/test/upgrade.bats`, `standalone/test/diagnose.bats`, `standalone/test/update.bats` (or the new `image_digest.bats`) — coverage above.
