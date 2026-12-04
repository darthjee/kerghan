# Verify apt accepts the wildcard pins

Before changing anything, show that apt resolves each image's version pattern in `pkg=version`, on both parent distros and both architectures. This is the go/no-go check for the whole approach.

Use the parent image pins from the root `images` file:

- `node` (Debian bookworm): pattern `3.2.7-1+deb12u*`
- `circleci-node` (Ubuntu noble): pattern `3.2.*`

For each image, on `linux/amd64` and `linux/arm64`, run as root inside the container:

```bash
apt-get update && apt-get install -y --dry-run --no-install-recommends "rsync=<pattern>"
```

For arm64, set up emulation first with the pinned `binfmt` image, as `bin/image.sh qemu` does. Then run one platform at a time, with a fresh pull each time:

```bash
docker rmi <image>@<digest> || true
docker run --rm --platform linux/arm64 --pull always -u root <image>@<digest> bash -c '<apt command above>'
```

Without the `docker rmi` and the fresh pull, Docker fails with `cannot overwrite digest sha256:...` when it re-pulls a digest already pulled for another platform. That failure is a Docker error, not an apt result: retry, do not record it as a pass or a fail.

## Acceptance

- Debian (both arches) selects a `3.2.7-1+deb12uN` build (last seen: `3.2.7-1+deb12u6`).
- Noble (both arches) selects the current `noble-updates`/`noble-security` build (last seen: `3.2.8-0ubuntu0.24.04.1`). If it selects the stale base-pocket `3.2.7-1ubuntu1`, that is a failure.

Record the version apt selects for each of the four combinations in the PR description.

If apt rejects a pattern or misses the acceptance above in any combination, stop here and report back with the output. Do not continue to the next steps and do not pick another approach.

## Files to Change

- None (verification only; results go in the PR description).
