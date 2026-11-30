# Release script reads pinned references

Rework `bin/release_kerghan_standalone.sh` so it releases exactly the pinned bytes:

- **Image references from `images`:**
  - `TENT_IMAGE` from the `tent` key, replacing `TENT_VERSION` from `version`;
  - `LOGS_IMAGE` from `docker-cli`, replacing the literal `docker:27.5.1-cli`;
  - `MYSQL_IMAGE` from `mysql` and `MYSQL_LEGACY_IMAGE` from `mysql-legacy`, replacing their literals.

  `require_tent_version` becomes a generic "required key missing or empty in `images`" guard, run before any docker call.
- **Parsing helpers** `ref_repo`, `ref_tag` and `ref_digest` split `repo:tag@sha256:hex`. `save_image` stops using `repo=${image%:*}`. The local re-tag name is `$(ref_repo):$(ref_tag)`, with no digest, which is what the offline `.env` references.
- **`platform_digest`** inspects the **full pinned reference**, so the platform digests come from the pinned index even if the tag has moved upstream.
- **`require_platform_manifest`** runs for `tent`, `mysql`, `mysql-legacy` and `docker-cli` (not only Tent), for each architecture, before saving. Update its message so it is no longer Tent-specific. `darthjee/kerghan:<version>` stays tag-based.
- **`setup_builder`** uses the pinned `binfmt` value (see step 03).

**Tests** (`scripts/test/release_kerghan_standalone.bats`, `helpers/release_standalone.bash`):

- the fixture repository gets an `images` file;
- the `tent=` cases become missing or empty `images` key cases;
- add cases for parsing references with `@sha256:` in `save_image`, for pulling the platform digest of the pinned index and re-tagging as plain `repo:tag`, and for the guard on each standalone image.

## Files to Change

- `bin/release_kerghan_standalone.sh` — `images` input, parsing helpers, guard for all standalone images, pinned inspection.
- `scripts/test/release_kerghan_standalone.bats`, `scripts/test/helpers/release_standalone.bash`, `scripts/test/fixtures/*.json` — updated suite and fixtures.
