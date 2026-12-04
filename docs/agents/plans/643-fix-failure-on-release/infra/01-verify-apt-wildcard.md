# Verify apt accepts the wildcard pins

Before changing anything, show that apt resolves a version glob in `pkg=version` on both parent distros and both architectures. This is the go/no-go check for the whole approach.

Use the parent image pins from the root `images` file:

- `node` (Debian bookworm): pattern `3.2.7-1+deb12u*`
- `circleci-node` (Ubuntu noble): pattern `3.2.7-1ubuntu1.*`

For each image, on `linux/amd64` and `linux/arm64` (arm64 through the pinned `binfmt` image, as `bin/image.sh qemu` does), run as root inside the container:

```bash
apt-get update && apt-get install -y --dry-run --no-install-recommends "rsync=<pattern>"
```

Record the version apt selects for each of the four combinations in the PR description.

If apt rejects the pattern in any combination, stop here and report back with the output. Do not continue to the next steps and do not pick another approach.

## Files to Change

- None (verification only; results go in the PR description).
