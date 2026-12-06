# Verify

1. Re-run the scan over the area:

   ```sh
   grep -rnE 'github\.com/[^/ ]+/[^/ ]+/(issues|pull)/[0-9]+|(issue|epic|PR|Epic|Issue)s? #[0-9]+|#[0-9]{2,}|\]\((\.\./)*(issues|plans)/' \
     docs/agents/architecture docs/agents/architecture.md
   ```

   The only remaining hits should be the verbatim `TODO(#324-migration)` markers (`frontend.md` ×2, `security.md` ×1) and markdown anchors.
2. Diff review: for every removed number, check that its sentence keeps the same fact or was deleted for being purely historical (only the #580/#589 aside in `releases.md` is expected to go).
3. Links: check every relative link and anchor touched (the new `inner-stack.md#mysql-93-to-8411-migration` and `../modules/integrations.md` links, the `#linking-and-sync` anchor, and any inbound link to the renamed `frontend.md` headings: `grep -rn 'issue-screens-561\|linking-and-sync-562' docs/`).
4. Run the image-pin check through docker-compose: `docker-compose run --rm --entrypoint scripts/bump_image.sh scripts_tests --check`.

## Files to Change
- None (verification only).
