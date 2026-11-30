# Pins file and generic bump tool

Create the root `images` pins file and `scripts/bump_image.sh`, the single tool that writes, syncs, checks and drift-checks every pin. Populate `images` with real digests for every key in [plan.md](../plan.md#shared-contracts).

## `scripts/bump_image.sh`

Bash 3.2 compatible, in the style of `scripts/bump_tent.sh`: `ROOT` overrides the repository root for tests, in-place edits go through a temp file + `mv` (BSD/BusyBox sed), and it fails before writing anything.

- **`bump_image.sh <key> <tag>`:** resolves `<repo>:<tag>` with `docker buildx imagetools inspect <ref> --format '{{json .Manifest}}'`. The pin is `.digest` of the index, or of the manifest when there is no `.manifests`.
  - **Multi-arch guard** for `tent`, `mysql`, `mysql-legacy`, `docker-cli` and `vault`: the result must be an index with both `linux/amd64` and `linux/arm64` (ignore `unknown/unknown` attestations and variants). Otherwise fail.
  - Then rewrite the `images` line and every synced copy. All or nothing: on any failure, no file changes.
- **`bump_image.sh <key>`:** re-resolve the tag already in `images` (accept an upstream rebuild).
- **`bump_image.sh --check`** (offline, never calls docker):
  - every `images` line is well-formed;
  - every code copy of each key's repository equals its `images` value;
  - every prose copy carries the same tag;
  - no code file references an in-scope repository without `@sha256:`.

  It lists each failure as `file:line: ...` and exits non-zero on any.
- **`bump_image.sh --drift`** (online): for each key, resolve the tag and compare it to the pinned digest. Print the stale keys (`key: pinned <d1>, tag now <d2>`) and exit non-zero when any key is stale. Never write.
- **Reference parsing** handles `repo:tag@sha256:hex`, repositories with a `/`, and tags with `-`/`.` (e.g. `1.0.50849-alpine`, `v1.10.3`, `27.5.1-cli`).
- **Copy discovery:** two arrays.
  - **Code files:** `docker-compose.yml`, `.circleci/config.yml`, `dockerfiles/*/Dockerfile` (including `kerghan_standalone`), `standalone/scripts/verify_client_ip/docker-compose.yml`, `standalone/scripts/smoke_test.sh`, `bin/image.sh`, `bin/release_kerghan.sh`, `bin/release_kerghan_standalone.sh`, `.claude/scripts/check_proxy.sh`.
  - **Prose files:** `docs/agents/architecture/infra/ci-jobs.md`, `ci-setup.md`, `releases.md`, `docs/agents/folder-structure.md`, `docs/agents/standalone/*.md`, `.claude/agents/proxy.md`, `.claude/agents/infra.md`, `README.md`.

  Match per repository name, so suffixed tags (`-arm64`) and `latest` are not copies. Exclude `docs/agents/architecture/security.md`, `docs/agents/external/`, `docs/agents/issues/` and `docs/agents/plans/`.
- Note: code files that read `images` at runtime (the standalone Dockerfile, the release script, `check_proxy.sh`) may hold no literal at all. `--check` only requires that any literal present is pinned.

## Tests: `scripts/test/bump_image.bats`

- Reuse `scripts/test/stubs/docker` and the `imagetools` fixtures.
- Add an index-level `.digest` to the index fixtures, plus any fixtures needed (e.g. a single-manifest fixture with `.digest`).
- Extend the stub, if needed, so `imagetools inspect` resolves `repo:tag@sha256:...` refs to fixtures.

Cases:

- a bump rewrites the pins line, the code copies and the prose tags, and leaves `latest`, suffixed tags, `security.md` and unrelated lines untouched;
- a refresh re-resolves the current tag;
- a single-manifest tag pins the manifest digest;
- a guarded key is refused on single-platform, amd64-only and missing-tag fixtures, with **no file changed**;
- `--check` passes on a synced tree and logs **no docker call**; it fails on a differing code copy, a differing prose tag, a malformed line and an unpinned in-scope reference;
- `--drift` lists exactly the stale keys, exits non-zero, and writes nothing.

## Populate

Run `scripts/bump_image.sh <key> <tag>` once per key in the contract table. For `binfmt`, choose an explicit current release tag of `tonistiigi/binfmt`. For `alpine`, choose an exact `3.x` tag (e.g. the current `3.N`). Commit the resulting `images`.

## Files to Change

- `images` — new: the pins file.
- `scripts/bump_image.sh` — new: the generic tool.
- `scripts/test/bump_image.bats` — new: its suite.
- `scripts/test/stubs/docker`, `scripts/test/fixtures/*.json` — add index digests and any new fixtures.
- `dockerfiles/scripts_tests/Dockerfile` — only if the suite needs another tool (it already has `jq`).
