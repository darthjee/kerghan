# Standalone docs and specs

- **`docs/agents/standalone/inner-stack.md`:** the `/vault/.env` contract (the five variables; the online and offline shapes; `images` as the source), MySQL via variables, and the `kerghan.env` image-override escape hatch.
- **`docs/agents/standalone/release-and-caveats.md`:**
  - the release pulls the platform digests of the pinned index and saves them re-tagged as plain tags;
  - every standalone image is guarded as multi-arch at bump time and release time;
  - an old online release may fail to pull if upstream garbage-collects a pinned digest, and the offline image is the durable option;
  - the outer image is still pulled by tag (#626).
- **`docs/agents/specs.md`**, *Standalone distribution* entry: the stack and environment-variable contract gains `MYSQL_IMAGE`/`MYSQL_LEGACY_IMAGE` and the online and offline reference shapes.
- **Prose image mentions** under `docs/agents/standalone/` stay tag-only (`--check` verifies the tag). Replace every mention of `tent=` in `version` with the `tent` key of `images`.
- **`.claude/agents/standalone.md`:** mention that inner image references come from the root `images` file (owned by infra).

## Files to Change

- `docs/agents/standalone/inner-stack.md`, `docs/agents/standalone/release-and-caveats.md` — the `.env` contract, release behavior and caveats.
- `docs/agents/specs.md` — the *Standalone distribution* entry.
- `.claude/agents/standalone.md` — a pointer to `images`.
