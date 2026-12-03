# Stamp lines and digest-aware image_ref

In `standalone/bin/kerghan`:

- Add `KERGHAN_IMAGE_DIGEST=""` and `KERGHAN_IMAGE_DIGEST_OFFLINE=""` right after `KERGHAN_VERSION`. Add a comment saying the release stamps them into the released copy only (`bin/release_kerghan_assets.sh`), that they are empty in the repository, and that they must never be edited by hand or by `scripts/bump_version.sh`.
- `image_ref [offline] [tag]` appends `@<digest>` for the variant **only when** the effective tag equals `KERGHAN_VERSION` (no `image-tag` override, or an override equal to the pinned version) **and** that variant's digest is non-empty. Otherwise it prints the plain tag reference, which is today's output. Update its comment.
- Every caller (`cmd_up`, `cmd_update` step 5, `diagnose`'s `want_image`) already goes through `image_ref`, so no other call site changes. `cmd_update`'s pull of the image now uses the digest reference of the newly installed client.

bats (new `standalone/test/image_digest.bats`, or extend an existing file that covers `image_ref`). Tests stamp the digests by setting the variables after sourcing, or via a stamped copy of the client in a temp dir:
- unstamped client → plain `<repo>:<tag>` and `<repo>:<tag>-offline`;
- stamped → `<repo>:<tag>@<online digest>` and `<repo>:<tag>-offline@<offline digest>`;
- `image-tag` set to another tag (including `latest`) → no digest;
- `up` passes the digest reference to `vault up --image` (vault stub), and `update` pulls it (docker stub).

## Files to Change
- `standalone/bin/kerghan` — stamp lines, `image_ref`.
- `standalone/test/image_digest.bats` (new) or the relevant existing bats files, plus stubs under `standalone/test/stubs` if needed.
