# Issue: Pin the outer kerghan-standalone image by digest in the client

## Description

Make the standalone client run the outer `darthjee/kerghan-standalone` image (online and `-offline`) by digest instead of by mutable tag. The release stamps the digests into the released client asset.

Spun off from #615 (Pin external container images by digest), where it was out of scope because this repository builds the image. The online variant's inner `darthjee/kerghan` pull is tracked separately in #635.

## Problem

The `kerghan` standalone client pulls the outer `darthjee/kerghan-standalone:<version>` image (and `-offline`) by **tag**: `image_ref` in `standalone/bin/kerghan`, with the tag coming from the stamped `KERGHAN_VERSION` or the `image-tag` config override. Tags are mutable, so a re-push of the same release tag changes what users run, even though `install.sh` and the client binary are verified through `SHA256SUMS`.

#615 pins every **external** image by digest but excludes images built by this repository, because pinning them in the repo is circular (the digest only exists after the push). This outer image is the largest pull a standalone user makes, so it deserves its own mechanism.

## Expected Behavior

- A released client runs `darthjee/kerghan-standalone:<version>[-offline]@sha256:<digest>`, with the digest fixed at release time and covered by `SHA256SUMS`.
- Re-pushing a release tag on Docker Hub does not change what a released client pulls or runs.
- Unstamped clients (the repository copy, dev builds) and `image-tag` overrides keep pulling by tag, as today.
- Existing instances started by tag are not recreated only because the client now pins a digest.

## Solution

Stamp the index digests of the released `kerghan-standalone:<version>` and `kerghan-standalone:<version>-offline` into the **released copy** of the client, at the moment the GitHub release assets are staged. The client then runs `darthjee/kerghan-standalone:<version>[-offline]@sha256:<digest>`. The committed `standalone/bin/kerghan` never carries a digest, so there is no circular commit.

### Stamp format (client)

- Two new lines in `standalone/bin/kerghan`, next to `KERGHAN_VERSION`, empty in the repository:
  ```sh
  KERGHAN_IMAGE_DIGEST=""
  KERGHAN_IMAGE_DIGEST_OFFLINE=""
  ```
- `image_ref <offline> <tag>` appends `@<digest>` for the variant **only when** the tag is the pinned `KERGHAN_VERSION` (no `image-tag` override) **and** that variant's digest is stamped. Otherwise it returns the plain tag reference, which is today's behavior.

### Release pipeline

1. **`bin/release_kerghan_standalone.sh`**: `build_push` passes `--metadata-file` to both `docker buildx build --push` calls and reads `containerimage.digest`, the multi-arch index digest. It writes both digests to a small file (e.g. `release/standalone-digests`, `online=sha256:…` / `offline=sha256:…`). The smoke test pulls the offline image **by that digest**, so the digest that gets stamped is the one that was smoke-tested. `promote` re-points `latest`/`latest-offline` as today.
2. **`.circleci/config.yml`**: `release-kerghan-standalone` runs `persist_to_workspace` for the digests file, and `release-kerghan-assets` (which already `requires` it) runs `attach_workspace`. The assets job has no Docker, and reading the digest back from the tag later would reopen the window this issue closes, so the digest is handed over instead of re-inspected.
3. **`bin/release_kerghan_assets.sh`**: `stage()` copies the client and then stamps both digest lines into the **staged copy** before computing `SHA256SUMS`, so the checksums cover the stamped client. `check_pins` additionally fails unless the staged client carries two well-formed `sha256:<64 hex>` digests. The script gets a `BASH_SOURCE` guard so bats can source it.

The ordering question from the original idea is already solved by the existing `requires` chain: the assets job only runs after the image push and smoke test.

### `image-tag` override

The override drops the digest: the stamped digest belongs to the `KERGHAN_VERSION` tag only, and any other tag (including `latest`) is pulled by tag as today. No new warning is needed, because the override is an explicit user choice and `kerghan update` already warns that it overrides the pinned image. There is no new config key for a user-chosen digest; that is out of scope.

### Drift checks, `up`, `update`, `diagnose`

- `recreate_reason` strips any `@sha256:…` before it parses repo/tag/version/variant. Today, `${current##*:}` on a digest reference would return the hex string.
- Comparison rule, shared by `up` and `diagnose` through one helper so they never disagree:
  - Same repo/tag, and both references carry a digest that differs → recreate ("image digest changed"). This is the case where a release tag was re-pushed.
  - Same repo/tag, and the running reference has no digest while the wanted one does → treated as **matching** (no restart). A container that predates this change, or was started by an unstamped client, is not recreated just because the reference string gained a digest.
  - Everything else (version compare, downgrade guard, variant, port) is unchanged.
- `kerghan update`: no logic change. The re-installed client carries the new digests, and step 5 pulls `image_ref`, which is now digest-pinned. The update's stamp check (`KERGHAN_VERSION="x.y.z"` line) stays as it is; a downloaded client without digests still works, by tag.
- `kerghan diagnose`: adds an `[info]` line saying whether the client is digest-pinned (stamped) or pulls by tag (unstamped/dev client, or an `image-tag` override), and uses the shared comparison for its "config wants image" line.

### Edge cases

- **Unstamped client** (repository copy, dev, bats): empty digests → pull by tag, exactly as today. Releases cannot ship one, because `check_pins` rejects it.
- **Re-run of `release-kerghan-standalone`** (re-push of the same tag): a new digest is produced and the assets job re-stamps and re-uploads (`--clobber`). Clients already installed keep the old digest, which still resolves by digest. That is the intended behavior: users keep running what they verified.
- **`latest` / `latest-offline`**: only reachable through `image-tag`, so always by tag.
- **Running instance started by tag before the upgrade**: not recreated by the digest alone (see the comparison rule).

### Backward compatibility

- Tags keep being published as today, so older clients keep working unchanged.
- The new client accepts running containers whose `.Config.Image` has no digest without recreating them.
- Docker accepts `repo:tag@sha256:<digest>`: the digest wins, and the full reference stays readable in `.Config.Image`, which `running_image` reads. Vault's `--image` only checks that the value is non-empty and passes it through to `docker` unchanged (`cli/lib/args.sh`, `cli/lib/container.sh` in darthjee/vault). The kerghan client always passes `--name kerghan`, so Vault's image-based naming, which strips both tag and digest anyway, does not apply. Keeping the tag in the reference is required: the version and downgrade logic parses it.

### Scope

In scope:
- The outer `darthjee/kerghan-standalone` online and offline images, as pulled by the client (`up`, `update`, `diagnose`).
- The release scripts and CircleCI wiring needed to stamp the digests.
- Docs: `docs/agents/standalone/release-and-caveats.md`, `client.md`, `client-update.md`, `client-diagnose.md`.

Out of scope:
- The inner `darthjee/kerghan:<version>` image, which the **online** variant pulls by tag on first boot (`standalone/vault/docker-compose.yml`). The offline variant already ships it inside the digest-pinned outer image. Pinning it for the online variant is the same circularity at the image-build level (the digest of `darthjee/kerghan` passed as a build argument into the standalone build) and is tracked in #635.
- A user-configurable digest override.
- Signing (cosign or similar).

### Alternatives considered

- **Commit the digest to the repo after the push**: rejected. It needs a post-release commit or a second tag, and the released tag's source would not match what ships.
- **Re-inspect the tag in the assets job** (`imagetools inspect`): rejected. It needs Docker/buildx in that job, and it reads the mutable tag again, which reopens a small re-push window. The metadata file + workspace hands over exactly the digest that was built and smoke-tested.
- **A separate digest manifest asset** read by the client at runtime: rejected as more moving parts for no gain, since the client is already the checksum-verified asset.

### Security considerations

The trust anchor becomes the GitHub release: the client asset is covered by `SHA256SUMS`, and the client fixes the image digest. A re-pushed or tampered Docker Hub tag (including a compromised Docker Hub account pushing over a release tag) no longer changes what a stamped client runs. This does not protect against a compromised GitHub release, nor against the online variant's inner `darthjee/kerghan` pull (#635).

### Testing strategy

- bats (`standalone/test`, both bash and the bash 3.2 job):
  - `image_ref` with and without stamped digests, per variant, with and without `image-tag`.
  - `recreate_reason` / the shared comparison: digest vs digest (same and different), tag-only vs digest, downgrade guard with digest references.
  - `diagnose` pinned/unpinned line and the "config wants image" line.
  - `update` pulls the digest reference.
- bats for the release scripts (stubbed `docker`/`gh`):
  - `release_kerghan_standalone.sh` writes the digests file from `--metadata-file` and smoke-tests by digest.
  - `release_kerghan_assets.sh` stamps the staged copy only, `SHA256SUMS` matches the stamped file, and `check_pins` rejects missing or malformed digests.

## Benefits

- Closes the last mutable link for the largest image a standalone user pulls: the release's `SHA256SUMS` becomes the single trust anchor for both the client and the image it runs.
- No circular commit: the repository copy of the client never changes because of a digest.
