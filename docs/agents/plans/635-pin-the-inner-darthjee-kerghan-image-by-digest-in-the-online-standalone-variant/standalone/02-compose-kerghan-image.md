# Run KERGHAN_IMAGE in the inner compose file

In `standalone/vault/docker-compose.yml`:
- the `kerghan` service becomes `image: ${KERGHAN_IMAGE}`;
- in the header, replace the `KERGHAN_VERSION` line with `KERGHAN_IMAGE` (the `darthjee/kerghan` image: pinned by the release's digest online, the plain tag offline);
- extend the escape-hatch paragraph to cover it.

## Files to Change
- `standalone/vault/docker-compose.yml`: `kerghan` image and header comment
