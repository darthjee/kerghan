# Write KERGHAN_IMAGE in the Dockerfile

In `dockerfiles/kerghan_standalone/Dockerfile`, `standalone` stage:

- Add `ARG KERGHAN_DIGEST=` next to `ARG KERGHAN_VERSION=latest`.
- In the `/vault/.env` `RUN`:
  - if `KERGHAN_DIGEST` is set and doesn't match `^sha256:[0-9a-f]{64}$`, fail with a clear message;
  - build `kerghan_ref=darthjee/kerghan:$KERGHAN_VERSION`, with `@$KERGHAN_DIGEST` appended when the digest is set;
  - write `KERGHAN_IMAGE=%s` in place of `KERGHAN_VERSION=%s`.
- Update the header usage comment and the `/vault/.env` comment: `darthjee/kerghan` is pinned by the release-provided digest, not from `images`.
- `standalone-offline`: its `sed` already strips the digest, so there's no code change. Update the comment that lists the tarballs: `kerghan.tar` holds `darthjee/kerghan:<v>`, saved from the pinned digest.

## Files to Change
- `dockerfiles/kerghan_standalone/Dockerfile`: `KERGHAN_DIGEST` arg, validation, `KERGHAN_IMAGE` line, comments
