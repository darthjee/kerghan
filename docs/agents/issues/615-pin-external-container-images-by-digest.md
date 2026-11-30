# Issue: Pin external container images by digest

## Description

Pin every external container image that Kerghan runs, builds on or ships, by its multi-arch index digest (`<repo>:<tag>@sha256:<digest>`), and make that a repository-wide convention. A dedicated root pins file is the single source of truth. A generic bump tool keeps it in sync, an offline CI check enforces it, and a weekly drift job reports when upstream tags move.

Deferred from #612 (Bump Tent to 1.3.0), where digest pinning was considered for Tent alone and rejected because no other image in the repository was digest-pinned: it should be a repository-wide convention, not a Tent-only one. Pinning the outer `darthjee/kerghan-standalone` image, which this repository builds, is tracked separately in #626.

## Problem

Every external image Kerghan runs or ships is pinned by tag only (e.g. `mysql:8.4.11`, `docker:27.5.1-cli`, `darthjee/tent:<version>`, `darthjee/vault:0.4.0`). Docker tags are mutable: a re-push of the same tag changes what Kerghan runs without any change in this repository.

This matters most where an image's bytes leave CI:

- **Production** — `upload_proxy_files` copies the Tent runtime out of the `darthjee/tent:<version>` CircleCI executor and rsyncs it to the deploy host.
- **Standalone users** — the online `kerghan-standalone` image pulls `TENT_IMAGE`, MySQL and the log collector on first boot, on the user's machine; the offline image preloads tarballs saved at release time.
- **Security rechecks** — #612 introduces a per-bump security recheck of Tent; a tag pin cannot guarantee the bytes that were rechecked are the bytes that ship.

## Expected Behavior

- Every reference in code to an in-scope external image (compose files, Dockerfile `FROM` lines, `.circleci/config.yml`, scripts, the generated `/vault/.env`) is `repo:tag@sha256:<index digest>`, and each one equals its line in the root pins file.
- The online standalone image's `/vault/.env` carries digest references, and its inner containers run exactly the pinned bytes. The offline image keeps tag-only references to tarballs that were saved from the pinned index.
- The Tent version lives in the pins file and no longer in `version`. `scripts/bump_tent.sh` and `scripts/bump_vault.sh` keep working as wrappers.
- `scripts_tests` fails on any stale copy, malformed pin, or unpinned reference to an in-scope repository, without any network call.
- A weekly scheduled CircleCI job reports, without credentials, which pins have drifted from their tags. Pinned builds keep working regardless.
- Every image that ships in standalone is guaranteed multi-arch (amd64 and arm64), at bump time and again at release time.

## Solution

### Proposal

Pin external images as `<repo>:<tag>@sha256:<digest>`, using the multi-arch **index** digest so the same reference serves `linux/amd64` and `linux/arm64`. Keep the tag in the reference for readability; the digest is what Docker resolves.

### Alternatives considered

The chosen approach is `<repo>:<tag>@sha256:<index digest>`. These alternatives were rejected:

| Alternative | Why rejected |
|---|---|
| **Release-time recheck only** (keep tags; the release resolves and verifies tag→digest) | It covers only the release moment. Online standalone installs still pull by tag later on users' machines, dev and CI builds stay unpinned, and the #612 recheck still would not cover the bytes that ship. |
| **Mirror external images into our own namespace or registry** | The mirror tags are still mutable, and our own account is the largest exposure anyway. It adds a copy pipeline, storage, and murkier provenance. |
| **Digest-only references** (`repo@sha256:...`) | Equally safe but unreadable: reviewers and the bump tooling lose the tag. Tag + digest costs nothing extra. |
| **Per-platform digests** | Breaks multi-arch references. Platform digests stay internal to the offline release (see *Edge cases*). |
| **Renovate / Dependabot managing digests** | Dependabot cannot see `.circleci/config.yml`, shell scripts, the `version` file or the generated `/vault/.env`. Renovate needs regex managers and a third-party app with write access, against the "drift report is the bump prompt, no write credentials in CI" policy. It could be layered on top of the pins later. |
| **Signature verification** (cosign / Docker Content Trust) | A different mechanism, and most images in scope are unsigned. Out of scope (see *Performance & security*). |
| **Vendoring every image as a tarball** | Heavy repository or artifact size, and it breaks the normal dev and CI pull flow. The offline standalone image already covers users who need frozen bytes. |

### Scope

Every **external** image — one not built by this repository — is pinned by multi-arch index digest, so digest pinning becomes a repository-wide convention rather than a per-image exception.

#### In scope

**Shipped images** (their bytes reach production or users' machines):

| Image | Where it ships |
|---|---|
| `darthjee/tent` | Production (copied out of the CircleCI executor and rsynced to the deploy host) and standalone (`TENT_IMAGE`) |
| `docker:27.5.1-cli` | Standalone `LOGS_IMAGE` (pulled online, or a preloaded tarball offline) |
| `mysql:8.4.11`, `mysql:9.3.0` | Standalone inner stack (`standalone/vault/docker-compose.yml`) |
| `darthjee/vault` | `FROM` of `dockerfiles/kerghan_standalone/Dockerfile` |
| `darthjee/scripts` | Build stage; `yarn_builder.sh` is copied into the kerghan, vite and release images |

**CI / test images** (never shipped, but a re-pushed tag can still change CI results, and some CI executors hold deploy secrets):

`darthjee/tent-test`, `bats/bats`, `bash:3.2`, `traefik/whoami`, `darthjee/navi-hey`, `circleci/circleci-cli`, `darthjee/circleci_node`, and `mysql` as a CircleCI service and in the root `docker-compose.yml`.

**Release tooling and test helpers** (run by scripts rather than referenced in compose or CI files):

| Image | Where it runs | Note |
|---|---|---|
| `tonistiigi/binfmt` | `docker run --privileged` in `bin/image.sh`, `bin/release_kerghan.sh` and `bin/release_kerghan_standalone.sh` (`setup_builder`) | **Untagged today** (implicitly `latest`) and privileged, in release jobs that log in to Docker Hub. Pin it to an explicit tag plus digest, as a priority. |
| `alpine:3` | `standalone/scripts/smoke_test.sh` (random value generation) | Floating major tag. Pin it to an exact tag plus digest. |

Both get pins-file keys and are covered by `--check` like any other in-scope image.

Every occurrence counts, in `docker-compose.yml` files, Dockerfiles, `.circleci/config.yml`, `bin/` and `scripts/`, and generated values such as `/vault/.env`. Tent alone appears today in the root `version` file, the root `docker-compose.yml` (twice) and `.circleci/config.yml` (four times).

#### Out of scope

- **Images built by this repository** (`darthjee/kerghan-base`, `circleci_kerghan-base`, `production_kerghan-base`, `vite_kerghan-base`, `darthjee/kerghan`). Pinning them is circular because the digest only exists after the push, and the root `version` file already governs them.
- **CircleCI-managed images**: machine images (`ubuntu-2204:current`), which cannot be digest-pinned, and `cimg/base:stable`.
- **Dev-only images**: `phpmyadmin/phpmyadmin` (currently untagged) and the local-only `darthjee/dev_kerghan` tag.

### Edge cases

#### Offline standalone keeps tag-only references

`bin/release_kerghan_standalone.sh` pulls each image's **per-platform** manifest by digest, re-tags it as `repo:tag` and `docker save`s it. The offline image runs compose with `--pull never`. A `repo:tag@sha256:<index digest>` reference cannot resolve against those tarballs, for two reasons: `docker load` on the classic image store does not restore RepoDigests, and even on the containerd store the loaded image's digest is the platform manifest digest, not the index digest.

Decision:

- The **online** standalone image's `/vault/.env` carries `repo:tag@sha256:<index digest>` references.
- The **offline** image's `/vault/.env` keeps plain `repo:tag` references. Its bytes are already pinned, because the release pulls them by digest and bakes the tarballs into the released image.
- The inner stack's MySQL references (`mysql:8.4.11`, `mysql:9.3.0`, hard-coded today in `standalone/vault/docker-compose.yml`) move into `/vault/.env` variables, so the online and offline images can differ. `standalone/scripts/smoke_test.sh` must assert the right shape for each variant.

#### Upstream drift is routine, not an incident

Official images (`mysql`, `bash`, `docker`, `bats`, ...) are rebuilt under the same tag whenever their base OS gets a patch. A digest that no longer matches its tag is therefore expected, and a pinned digest keeps working regardless.

Decision:

- The PR-level check (`scripts_tests`) does **not** fail on drift. It verifies only that references are well-formed and consistent, with no repository-level duplicate that disagrees.
- A separate drift job, scheduled or manual, **reports** which pinned digests no longer match their tags. Bumping stays a deliberate change, re-reviewed like any other bump (including the #612 Tent security recheck).

#### Smaller cases

- **The pinned digest disappears upstream** (Docker Hub garbage-collects untagged manifests, or the repository is deleted). Builds fail until the pin is bumped. Old *online* standalone releases can no longer pull that image, while offline releases are unaffected. This is accepted and documented: the offline image is the durable option.
- **The image has a single manifest, not an index.** The tooling pins whatever digest the tag resolves to (the index digest when there is one, otherwise the manifest digest). Only Tent keeps #612's hard multi-arch requirement.
- **Tag and digest edited out of step.** The bump tooling always updates both together. The drift job catches a tag that was edited by hand without its digest.
- **Parsing a reference that contains a digest.** Code that splits references naively breaks on `@sha256:`, e.g. `save_image`'s `repo=${image%:*}`. Every such parser must handle `repo:tag@sha256:digest`.

### Backward compatibility

- **Existing standalone installs upgrade with no user action.** `/vault/.env` is written when the image is built, and user secrets live separately in `~/.kerghan/kerghan.env`. The new image variables (including `MYSQL_IMAGE` / `MYSQL_LEGACY_IMAGE`) therefore arrive with the new image, and `kerghan update-env` is not needed.
- **Data volumes are unaffected.** Pinning by digest keeps the same MySQL versions (8.4.11, and 9.3.0 for the #469 `migrate-mysql-9` profile).
- **Online installs may pull once.** That happens after upgrading, if the locally cached image (pulled by tag earlier) is not the pinned digest. Offline installs keep tag-only references and behave exactly as today.
- **`standalone/install.sh` is unaffected.** Its `VAULT_VERSION` only builds the URL of Vault's installer script, and it still matches the tag part of `FROM darthjee/vault:<tag>@sha256:...`. `scripts/bump_vault.sh` must rewrite the digest along with the tag.
- **User overrides stay an escape hatch.** `kerghan.env` reaches the Vault container through `--env-file`, and compose prefers environment variables over `/vault/.env`. A user can therefore set `TENT_IMAGE`, `LOGS_IMAGE`, `MYSQL_IMAGE` or `MYSQL_LEGACY_IMAGE` in `kerghan.env` and bypass the pin. This stays allowed, but is documented: overriding an image variable means running an unpinned image, at the user's own responsibility. The header comment of `standalone/vault/docker-compose.yml` ("fixed values are literals") and the *Standalone distribution* entry in `docs/agents/specs.md` must list the image variables as the documented exception.
- **The outer image is out of scope here.** The client still pulls `darthjee/kerghan-standalone:<version>` by tag (this repository builds it). Pinning it is tracked separately in #626.
- **The dev workflow sees no change** beyond a one-time pull of each pinned digest.

### Performance & security

#### What pinning protects against

A `@sha256:` reference is content-addressed: Docker verifies the bytes it receives against the digest, so no registry, mirror or compromised account can substitute other bytes. That covers:

- a malicious re-push of a tag, the largest exposure being the `darthjee` Docker Hub account itself (`darthjee/tent`, `vault`, `scripts`, `navi-hey`);
- an accidental re-push of a tag with bytes nobody reviewed;
- rechecks that miss what ships: the #612 Tent security recheck now covers exactly the bytes that ship.

#### What it does not protect against

- **Trust on first use.** A pin freezes whatever was trusted at bump time. Bump-time review (e.g. the #612 recheck) remains the real control.
- **Missed patches.** Official images (`mysql`, `docker`, `bash`, ...) no longer silently pick up base-OS CVE fixes when they are rebuilt under the same tag. **Policy:** the scheduled drift report (see *Edge cases*) is the prompt to bump, and security patches arrive through deliberate bumps at the maintainer's pace, with no SLA. This must be documented where the pins are explained.
- **Compromise of this repository.** Anyone who can edit the pins can change them. That is unchanged.

#### Out of scope

Image signature and provenance verification (cosign, Docker Content Trust, SBOM/attestations). It is a different mechanism, and most images in scope are unsigned.

#### Performance and reliability

- **The PR-level check is offline.** It validates the shape and consistency of references only, with no registry calls, so there is no network flakiness and no Docker Hub rate limits on every push.
- **The drift job's cost is negligible.** About one manifest GET per pinned image (about 15 pulls per run against Docker Hub's anonymous limit of 100 per 6 hours per IP), which is fine for a scheduled job. It runs anonymously, with **no credentials** in its context (no deploy keys, no Docker Hub or GitHub tokens).
- **Privileged release helper.** `tonistiigi/binfmt` runs `--privileged` next to Docker Hub credentials in the release jobs. Pinning it closes the riskiest unpinned reference in the repository today.
- **Builds and pulls get no heavier.** Image sizes and pull volume are unchanged, and BuildKit skips tag resolution for digest references.
- **To verify while planning:** that CircleCI's docker executor and `services` images accept the `repo:tag@sha256:` form. If they do not, use `repo@sha256:` there, with the tag in a comment.
- **Bats suites stub every registry call** (`docker buildx imagetools inspect`), so tests never touch the network.

### Where pins live (single source of truth)

#### A dedicated pins file

A new root file (working name `images`; the final name is settled at planning) is the **single source of truth** for every external image in scope. It holds one keyed line per image, in the same `key=value` shape as the root `version` file, so consumers read it the same way (`grep '^<key>='`):

```text
tent=darthjee/tent:1.4.0@sha256:…
tent-test=darthjee/tent-test:1.4.0@sha256:…
mysql=mysql:8.4.11@sha256:…
mysql-legacy=mysql:9.3.0@sha256:…
docker-cli=docker:27.5.1-cli@sha256:…
vault=darthjee/vault:0.4.0@sha256:…
scripts=darthjee/scripts:0.15.0@sha256:…
…
```

- A key exists **per image**, not per version: `tent` and `tent-test` share a tag but have different digests.
- The root `version` file goes back to holding only this repository's own versions.

#### Tent moves out of `version`

The `tent=X.Y.Z` entry introduced by #612 is **removed from `version`**. Its consumers switch to the pins file's `tent` key:

- `dockerfiles/kerghan_standalone/Dockerfile` (the bind-mounted read that writes `/vault/.env`);
- `bin/release_kerghan_standalone.sh` (`TENT_VERSION` / `TENT_IMAGE`, and `require_tent_version`);
- `.claude/scripts/check_proxy.sh`;
- `scripts/bump_tent.sh` itself, which is reworked or replaced by the bump tooling;
- the docs that describe `version` as the source of truth for Tent.

#### Consumers that read the file

These read the pins file directly, which removes today's hard-coded duplicates:

- **The standalone Dockerfile** writes `/vault/.env` from it (`TENT_IMAGE`, `LOGS_IMAGE`, `MYSQL_IMAGE`, `MYSQL_LEGACY_IMAGE`). This replaces the literal `docker:27.5.1-cli`. The offline stage writes tag-only values derived from the same lines (see *Edge cases*).
- **`bin/release_kerghan_standalone.sh`** takes `TENT_IMAGE`, `LOGS_IMAGE`, `MYSQL_IMAGE` and `MYSQL_LEGACY_IMAGE` from it, replacing its own literals.

#### Synced copies

Some files cannot read the pins file. They hold literal copies, written by the bump tooling and verified by the offline check:

- **Code copies** carry the full `repo:tag@sha256:digest`: `.circleci/config.yml`, the root `docker-compose.yml`, `standalone/scripts/verify_client_ip/docker-compose.yml`, and the `FROM` lines of Dockerfiles (`darthjee/scripts`, `darthjee/vault`, `bats/bats`, `bash:3.2`). Passing them as `ARG`s was rejected, because every build invocation would then need a `--build-arg`.
- **Prose copies** (`docs/`, `.claude/agents/*.md`) keep the **tag only**, since a digest is noise in prose. The check verifies their tag.
- `docs/agents/architecture/security.md`'s recheck pin keeps moving only by hand, as today (#612).
- The existing `bump_tent.sh` copy regex (`PIN_END` expects whitespace, a backtick or end of line after the tag) does not match `@sha256:` and must be reworked.

### Bump and drift tooling

#### One generic script

A single script (working name `scripts/bump_image.sh`) drives everything from the pins file:

| Command | Network | Behavior |
|---|---|---|
| `bump_image.sh <key> <tag>` | yes | Resolves `<repo>:<tag>` with `docker buildx imagetools inspect --format '{{json .Manifest}}'` and takes the index digest (the manifest digest when the tag has no index). Rewrites the pins-file line and every synced copy. |
| `bump_image.sh <key>` | yes | Re-resolves the **current** tag: the deliberate "accept the upstream rebuild" bump after drift. |
| `bump_image.sh --check` | **no** | The PR-level check run by the `scripts_tests` CircleCI job (detailed below). |
| `bump_image.sh --drift` | yes | Resolves every key's tag and lists each pin whose digest no longer matches its tag. Exits non-zero when any pin is stale. |

`--check` verifies that:

- every pins-file line is well-formed: `<key>=<repo>:<tag>@sha256:<64 hex>`;
- every **code** copy of an image equals its pins-file line;
- every **prose** copy carries the same tag;
- no code file references an in-scope repository **without** `@sha256:`. This is what keeps the convention repository-wide: a new unpinned reference fails CI.

Copy discovery uses one list of code files and one list of prose files, scanned per repository name. This replaces the per-script `FILES` arrays.

#### Existing scripts

- **`scripts/bump_tent.sh X.Y.Z`** stays as a thin wrapper that bumps `tent` and `tent-test` together, because #612 requires them to move in lockstep. Its `--check` delegates to the generic check.
- **`scripts/bump_vault.sh X.Y.Z`** keeps its non-image edits (`VAULT_VERSION` in `standalone/install.sh` and the Vault installer URLs) and delegates the image pin to `bump_image.sh vault X.Y.Z`.

#### Multi-arch guard for every standalone image

Standalone ships for `linux/amd64` and `linux/arm64`, so the bump **refuses** any image used inside standalone (`tent`, `mysql`, `mysql-legacy`, `docker-cli`, `vault`) unless its tag is a multi-arch index with both platforms. This extends #612's Tent-only guard. CI-only images may stay single-arch.

#### Drift job

- A **weekly scheduled CircleCI pipeline** runs `bump_image.sh --drift`. A red job is the report (see *Edge cases* and *Performance & security*). The schedule trigger is configured in CircleCI project settings, and the workflow must run only on that trigger, never on regular pushes or PRs.
- The job runs **anonymously**: no deploy keys and no Docker Hub or GitHub tokens in its context.
- The same command can be run locally (directly or through `docker-compose`) at any time.

### Testing strategy

#### Script suites (`scripts/test/`, run by `scripts_tests`)

Reuse the existing `docker` stub and `imagetools` JSON fixtures, adding the index `.digest` field where it is missing.

**New `bump_image.bats`:**

- A bump rewrites the pins-file line, every code copy (`tag@digest`) and every prose copy (tag only), and leaves unrelated lines untouched.
- A refresh (no tag) re-resolves the current tag.
- A single-manifest tag pins the manifest digest.
- **Multi-arch guard:** every standalone key is refused on the single-platform, amd64-only and missing-tag fixtures, and **nothing is written** (no partial update of the pins file or copies).
- `--check` **never calls docker** (asserted through the stub's call log). It fails on a code copy that differs, a prose tag that differs, a malformed pins line, and an in-scope repository referenced without `@sha256:`.
- `--drift` lists exactly the stale keys, exits non-zero when any key is stale, and writes nothing.

**Reworked suites:**

- `bump_tent.bats`: the wrapper bumps `tent` and `tent-test` in lockstep, and its `--check` delegates to the generic check.
- `release_kerghan_standalone.bats`: image references come from the pins file (the `tent=`-in-`version` cases become missing or empty pins-key cases), and `repo:tag@sha256:` references are parsed correctly by `save_image` / `platform_digest`.

#### CI step

The `scripts_tests` step "Tent pins in sync" (`scripts/bump_tent.sh --check`) becomes `bump_image.sh --check`.

#### Standalone smoke test (`standalone/scripts/smoke_test.sh`)

- **Online image:** each `TENT_IMAGE`, `LOGS_IMAGE`, `MYSQL_IMAGE` and `MYSQL_LEGACY_IMAGE` in `/vault/.env` matches `repo:tag@sha256:<64 hex>` **and equals its pins-file line**. This replaces today's plain-tag regex for `TENT_IMAGE`.
- **Offline image** (`SMOKE_EXPECT_OFFLINE=true`): each value is tag-only and equals the tag part of its pins-file line.
- **Online image, after boot:** each running inner container's image `RepoDigests` contains its pinned index digest, which proves Docker actually ran the pinned bytes, not just that `.env` names them.

#### Pipeline as proof

Once the CircleCI executors and services are pinned, a green pipeline is itself the check that CircleCI accepts `repo:tag@sha256:` references (the to-verify item under *Performance & security*).

### Release script and standalone `.env`

`bin/release_kerghan_standalone.sh`:

- **Reference parsing in one place.** Small helpers (`ref_repo`, `ref_tag`, `ref_digest`) split `repo:tag@sha256:<digest>`. `save_image` stops deriving the repository with `${image%:*}`, which would cut inside the digest.
- **Inspect the pinned index, not the tag's current state.** `platform_digest` runs `docker buildx imagetools inspect` on the **full pinned reference**, so the per-platform digests that are pulled and saved come from exactly the pinned index, even if upstream has re-pushed the tag since. This makes the offline tarballs as pinned as the online references.
- **Multi-arch guard at release for every standalone image.** `require_platform_manifest` runs for `tent`, `mysql`, `mysql-legacy` and `docker-cli`, not only Tent. This is defense in depth on top of the bump-time guard, because a hand-edited pin can skip the bump. `darthjee/kerghan:<version>` stays tag-based (out of scope, see #626).
- **Offline images are re-tagged to the tag only.** `save_image` keeps `docker tag <repo>@<platform digest> <repo>:<tag>` with no digest, which is exactly what the offline `/vault/.env` references.
- **Image references come from the pins file**, replacing `TENT_VERSION` from `version` and the literal `LOGS_IMAGE`, `MYSQL_IMAGE` and `MYSQL_LEGACY_IMAGE`.

`dockerfiles/kerghan_standalone/Dockerfile`:

- The **`standalone`** (online) stage bind-mounts the pins file (as it does `version` today) and writes `TENT_IMAGE`, `LOGS_IMAGE`, `MYSQL_IMAGE` and `MYSQL_LEGACY_IMAGE` with their full `tag@digest` references.
- The **`standalone-offline`** stage derives its `/vault/.env` from the inherited one by stripping the `@sha256:<digest>` suffix. Both variants come from the same lines, so they cannot diverge.

Docs: the *Standalone distribution* entry in `docs/agents/specs.md` and the header of `standalone/vault/docker-compose.yml` list the new variables, the online and offline shapes, and the `kerghan.env` override escape hatch (see *Backward compatibility*).

## Benefits

- A re-push of a tag, whether malicious, accidental, or a routine upstream rebuild, can no longer change what Kerghan builds, runs in CI, deploys to production or ships to standalone users.
- The #612 Tent security recheck covers exactly the bytes that ship.
- One source of truth replaces today's scattered literals (Tent written in seven places, the duplicated `docker:27.5.1-cli`, MySQL hard-coded in the standalone compose file).
- Upstream updates, including base-OS security patches, arrive through deliberate, reviewable bumps that the drift job prompts.
