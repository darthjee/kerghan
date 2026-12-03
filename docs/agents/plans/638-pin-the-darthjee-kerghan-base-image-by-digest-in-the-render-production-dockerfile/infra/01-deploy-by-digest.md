# Deploy by digest

Make `scripts/deploy.sh` request a deploy of the pinned image instead of moving the service branch.

- `render.sh`: `deploy <service_id> <image_url>` sends `Content-Type: application/json` and the body `{"imageUrl": "<image_url>"}` (built with `jq -nc`), keeping `-sS --fail-with-body`. Remove `update_service_branch`.
- `deploy.sh`: remove `RENDER_DOCKERFILE` and `check_dockerfile_version`.
- Read the digest from `KERGHAN_DIGEST_FILE` (default `$SCRIPTS_DIR/../release/kerghan-digest`), line `kerghan=`. A missing file, a missing or duplicated line, or a value not matching `^sha256:[0-9a-f]{64}$` fails with a message naming `release-kerghan`, before any Render API call. Make sure a failure inside a command substitution stops the script.
- `force_deploy <tag> <digest>`: both mandatory, digest validated the same way, never resolved from the tag. It builds `docker.io/darthjee/kerghan@<digest>`, deploys it and watches the returned deploy id as today. Print the tag and the image URL.
- `run_deploy`: `checkLastVersion` first (unchanged), then read the digest and call `force_deploy "$CIRCLE_TAG" "<digest>"`. An empty `CIRCLE_TAG` still fails without calling the API.
- Tests: the deploy POST carries the pinned `imageUrl`; no `PATCH` is made; missing, malformed and duplicated digests fail without calling curl; `force_deploy` without a digest fails; the digest is never taken from the tag. Remove the Dockerfile-version and branch-update tests. In the helpers and the curl stub, replace `write_dockerfile`, `branch_patch`, `RENDER_DOCKERFILE` and `STUB_PATCH_FAIL` with a digest-file writer and the new expected POST.

## Files to Change
- `scripts/deploy.sh` — digest reading and validation, new `force_deploy` signature.
- `scripts/render.sh` — `imageUrl` body in `deploy`, drop `update_service_branch`.
- `scripts/test/deploy.bats` — new and removed cases.
- `scripts/test/helpers/setup.bash` — digest-file helper and expected request.
- `scripts/test/stubs/curl` — drop the `PATCH` case.
