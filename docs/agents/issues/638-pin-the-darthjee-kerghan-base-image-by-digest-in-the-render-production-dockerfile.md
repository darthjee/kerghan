# Issue: Pin the darthjee/kerghan base image by digest in the Render production Dockerfile

## Description

Deploy the Render production service from the exact `darthjee/kerghan` image `release-kerghan` pushed, pinned by its multi-arch index digest. Spun off from #635 (Pin the inner darthjee/kerghan image by digest in the online standalone variant), where it was out of scope.

## Problem

`dockerfiles/production_kerghan/Dockerfile` (the thin Dockerfile Render builds from the release tag) starts `FROM darthjee/kerghan:<version>`, by **tag**. Tags are mutable, so re-pushing a release tag of `darthjee/kerghan` changes what production runs on the next Render build, the same weakness #635 fixes for the online standalone variant.

## Expected Behavior

- A release deploys to Render the image `docker.io/darthjee/kerghan@sha256:<digest>`, with the digest recorded by `release-kerghan`.
- A deploy without a valid digest fails before any Render API call.
- Re-pushing a release tag of `darthjee/kerghan` does not change what production runs.

## Solution

Turn the Render `kerghan` service from Git-backed (building the thin Dockerfile) into an **image-backed** service, and have CI deploy the exact index digest `release-kerghan` pushed.

### Delivery mechanism

- `build-and-release` attaches the CircleCI workspace and `scripts/deploy.sh` reads the `kerghan=` line of `release/kerghan-digest`.
- It requests `POST /v1/services/{id}/deploys` with `{"imageUrl": "docker.io/darthjee/kerghan@sha256:<digest>"}` and watches the returned deploy id as today. The branch update is removed.
- Render only lets `imageUrl` change the tag or digest; host, repository and image name must match the image configured on the service.

### One-time manual step (Render dashboard)

Before the first release that carries this change: Settings > Build > Source > Edit, and select the existing image `docker.io/darthjee/kerghan:<currently released version>`. The switch may trigger a deploy on its own, so pointing at the running version keeps it harmless. Afterwards, check that the service id, URL, environment variables and health still hold (Render's docs do not state this explicitly). Tags released before this change cannot be deployed by their old pipeline once the service is switched.

### Alternatives rejected

- **Digest as a Render environment variable used as a Docker build arg in `FROM`**: no dashboard switch, but a stale variable silently wins over the tag (Docker ignores the tag when a digest is given), so another release could run unnoticed. Use of such a build arg in `FROM` on Render is also unconfirmed.
- **CI commits the pinned `FROM` to a deploy branch**: needs a Git write credential in CI.
- **Resolving the digest from the tag at deploy time**: reads the mutable tag again, so a re-pushed tag would be pinned silently (same reasoning as #635).
- **Verifying after the deploy, or relying on Docker Hub tag protection**: detects or restricts, but does not pin.

### Scope

In scope:
- `scripts/deploy.sh` / `scripts/render.sh`: deploy by digest.
- `.circleci/config.yml`: workspace attachment in `build-and-release`.
- Removal of `dockerfiles/production_kerghan/Dockerfile`, its rewrite in `scripts/bump_version.sh` and the `check_dockerfile_version` check.
- Tests and docs.

Out of scope: the `*-base` images, image signing, the frontend/proxy deploy, and the standalone distribution (#626, #635).

### Edge cases

- Missing file, missing or duplicated `kerghan=` line, or a value that is not `sha256:<64 hex>`: the deploy fails before any Render API call.
- Empty `CIRCLE_TAG`, or HEAD not the latest tag: behaviour unchanged.
- Re-running only `build-and-release` reuses the workspace, so it deploys the same digest. Re-running `release-kerghan` pushes a new digest, so `build-and-release` must be re-run after it.
- Manual deploy: `scripts/deploy.sh force_deploy <tag> <digest>`; the digest is mandatory and never resolved from the tag. It is available in the `release-kerghan` job log.
- Rollback: a Render dashboard rollback of a digest deploy reuses that exact digest. It fails if the image is no longer available in the registry.

### Backward compatibility

- Same service id, URL and database; no application change. `ENTRYPOINT` (boot migrations) is unchanged, since the same image runs.
- `force_deploy` gains a required argument.
- This replaces the Git-backed thin Dockerfile design of #341 / #362.

### Testing

- `scripts/test/deploy.bats`: the deploy request carries the pinned `imageUrl`; no branch update is made; missing or malformed digests fail without calling the API; `force_deploy` without a digest fails. Dockerfile-version tests are removed.
- Bump-script tests and helpers drop the Render Dockerfile.
- First real release, checked by hand: the live deploy's image reference matches the digest in the `release-kerghan` log. The image reference configured on the service is handled by the maintainer; `deploy.sh` does not need to update it.

### Security

- No new credential: the same `RENDER_API_KEY`, and `darthjee/kerghan` is a public image, so no registry credential.
- The pin protects against a release tag being re-pushed after `release-kerghan`. It does not protect against a compromised build, CI or Render API key.

### CI and docs

- `docs/agents/architecture/infra/releases.md` ("Render deploy", `release-kerghan`), `ci-jobs.md`, `ci-setup.md`, `workflow.md`, `docs/agents/folder-structure.md`, `docs/agents/specs.md` where it describes the Render deploy, and `.claude/agents/infra.md`.

## Benefits

- Production runs exactly the bytes the release produced.
- No new credential is needed.
